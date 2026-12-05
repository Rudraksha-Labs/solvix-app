"use client";

import { Lock } from "lucide-react";
import type { ReactNode } from "react";

import { Button } from "@/components/form/button";
import { BrowserImage } from "@/components/ui/browser-image";
import { changeTask, type WorkTask } from "@/lib/test-form";
import { countWords, WRITING_CRITERIA } from "@/lib/writing";

import { NumberInput, TextBox } from "./bits";
import { useForm } from "./form-context";
import { modelAnswerWords } from "./form-words";
import styles from "./form.module.css";
import { UploadField } from "./upload-field";

/**
 * A Writing task (stories 221 and 222): its text, which Criteria mark it, the Task 1 picture with
 * a preview, the minimum words, and the Model Answer with its word count, shown to Students only
 * after the test.
 */

type TaskProps = { readonly section: number; readonly task: WorkTask };

const PICTURE_SIZE = { width: 720, height: 480 } as const;

function Criteria({ section, task }: Readonly<TaskProps>): ReactNode {
  const { work, edit } = useForm();
  const fixed = work.kind === "module";
  return (
    <fieldset className={styles["choices"]}>
      <legend>Which Criteria mark it</legend>
      <div className={styles["segment"]}>
        {([1, 2] as const).map((place) => (
          <label key={place}>
            <input
              type="radio"
              name={`criteria-${String(section)}`}
              checked={task.task === place}
              disabled={fixed}
              onChange={() => {
                edit((now) => changeTask(now, section, { task: place }));
              }}
            />
            Task {place}: {WRITING_CRITERIA[place][0]}
          </label>
        ))}
      </div>
      <span className={styles["hint"]}>
        {fixed
          ? "A Module Mock has Task 1, then Task 2."
          : "Task 1 describes a chart, graph, table or diagram; Task 2 is an essay."}
      </span>
    </fieldset>
  );
}

function PictureUpload({ section, task }: Readonly<TaskProps>): ReactNode {
  const { edit, files } = useForm();
  return (
    <div className={styles["fields"]}>
      <UploadField
        label="Image of the chart, graph, table or diagram"
        hint="PNG, JPG or WebP."
        accept="image/png,image/jpeg,image/webp"
        stem={`task-${String(section + 1)}-picture`}
        onAdded={(image) => {
          edit((now) => changeTask(now, section, { image }));
        }}
      />
      <Picture
        task={task}
        url={task.image === "" ? null : (files[task.image] ?? null)}
        onRemove={() => {
          edit((now) => changeTask(now, section, { image: "" }));
        }}
      />
    </div>
  );
}

function Picture({
  task,
  url,
  onRemove,
}: Readonly<{ task: WorkTask; url: string | null; onRemove: () => void }>): ReactNode {
  if (task.image === "")
    return (
      <span className={styles["hint"]}>
        No image yet. An Academic Task 1 needs one; a letter does not.
      </span>
    );
  return (
    <figure className={styles["figure"]}>
      {url === null ? null : (
        <BrowserImage
          src={url}
          alt={`The picture for Task ${String(task.task)}`}
          unoptimized
          {...PICTURE_SIZE}
        />
      )}
      <figcaption className={styles["addAnswer"]}>
        <span className={styles["hint"]}>{task.image}: what Students see beside the task.</span>
        <Button variant="ghost" small onClick={onRemove}>
          Remove the image
        </Button>
      </figcaption>
    </figure>
  );
}

function ModelAnswer({ section, task }: Readonly<TaskProps>): ReactNode {
  const { edit } = useForm();
  const words = countWords(task.modelAnswer);
  const short = task.minWords !== null && words < task.minWords;
  return (
    <div className={styles["fields"]}>
      <TextBox
        label="Model Answer (the ideal answer every Student sees; AI never writes one)"
        rows={10}
        reading
        value={task.modelAnswer}
        onText={(modelAnswer) => {
          edit((now) => changeTask(now, section, { modelAnswer }));
        }}
      />
      <p className={short ? styles["warn"] : styles["hint"]} aria-live="polite">
        {modelAnswerWords(words, task.minWords)}
      </p>
      <p className={styles["hint"]}>
        <Lock aria-hidden="true" width={14} height={14} /> The Model Answer is shown to Students
        only after the test.
      </p>
    </div>
  );
}

export function TaskEditor(props: Readonly<TaskProps>): ReactNode {
  const { edit } = useForm();
  const { section, task } = props;
  return (
    <div className={styles["card"]} id={`section-${String(section)}`}>
      <TextBox
        label="Task text"
        rows={4}
        reading
        value={task.text}
        onText={(text) => {
          edit((now) => changeTask(now, section, { text }));
        }}
      />
      <Criteria {...props} />
      {task.task === 1 ? <PictureUpload {...props} /> : null}
      <NumberInput
        label="Minimum words"
        hint={
          task.task === 1
            ? "The real exam asks for 150 in Task 1."
            : "The real exam asks for 250 in Task 2."
        }
        value={task.minWords}
        onNumber={(minWords) => {
          edit((now) => changeTask(now, section, { minWords }));
        }}
      />
      <ModelAnswer {...props} />
    </div>
  );
}
