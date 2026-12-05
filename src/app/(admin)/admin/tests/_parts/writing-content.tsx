import { CircleCheck, ImageOff, Lock, TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";

import { BrowserImage } from "@/components/ui/browser-image";
import type { TestFile } from "@/lib/test-format";
import type { PictureAddress } from "@/modules/question-bank";

import styles from "./content.module.css";
import { writingTasks, type ReadableTask } from "./writing-tasks";

/**
 * A Writing Test's tasks on its page (ticket 28; story 221; prototype: Admin, a Writing Test's
 * page): each task's text, which Criteria apply, its picture as Students see it (by a
 * short-lived address, never a public link), the minimum, and the Model Answer with its word
 * count and the note that Students see it only after the test. Every text is shown as typed.
 */

/** A picture's natural size is not known; these keep its shape while it loads. */
const PICTURE_SIZE = { width: 720, height: 480 } as const;

function Picture({
  task,
  url,
}: Readonly<{ task: ReadableTask; url: string | undefined }>): ReactNode {
  if (task.image === null) return null;
  if (url === undefined)
    return (
      <p className={styles["file"]} data-missing="true">
        <ImageOff aria-hidden="true" strokeWidth={2.2} />
        <span>{task.image} is not added yet: add it under Pictures and recordings.</span>
      </p>
    );
  return (
    <figure className={styles["figure"]}>
      <BrowserImage
        src={url}
        alt={`The picture for ${task.heading}: ${task.image}`}
        unoptimized
        {...PICTURE_SIZE}
      />
      <figcaption className={styles["file"]}>
        Preview: what Students see beside the task.
      </figcaption>
    </figure>
  );
}

function ModelAnswer({ task }: Readonly<{ task: ReadableTask }>): ReactNode {
  return (
    <div className={styles["model"]}>
      <b>Model Answer</b>
      {task.modelAnswer.map((paragraph, index) => (
        <p key={`${String(index)}-${paragraph.slice(0, 20)}`}>{paragraph}</p>
      ))}
      <p className={styles["count"]} data-short={task.short ? "true" : "false"}>
        {task.short ? (
          <TriangleAlert aria-hidden="true" strokeWidth={2.2} />
        ) : (
          <CircleCheck aria-hidden="true" strokeWidth={2.2} />
        )}
        <span>{task.modelWords}</span>
      </p>
      <p className={styles["file"]}>
        <Lock aria-hidden="true" strokeWidth={2.2} />
        <span>The Model Answer is shown to Students only after the test.</span>
      </p>
    </div>
  );
}

function Task({
  task,
  index,
  url,
}: Readonly<{ task: ReadableTask; index: number; url: string | undefined }>): ReactNode {
  const id = `ts-task-${String(index)}`;
  return (
    <section className={styles["section"]} aria-labelledby={id} data-task={index}>
      <h3 id={id}>{task.heading}</h3>
      <p className={styles["line"]}>
        <b>{task.criteria}.</b> {task.criteriaLine}
      </p>
      {task.paragraphs.map((paragraph, at) => (
        <p key={`${String(at)}-${paragraph.slice(0, 20)}`} className={styles["paragraph"]}>
          {paragraph}
        </p>
      ))}
      <Picture task={task} url={url} />
      <p className={styles["line"]}>{task.minimum}</p>
      <ModelAnswer task={task} />
    </section>
  );
}

export function WritingContent({
  test,
  pictures,
}: Readonly<{ test: TestFile; pictures: readonly PictureAddress[] }>): ReactNode {
  const urls = new Map(pictures.map((picture) => [picture.name, picture.url]));
  return writingTasks(test).map((task, index) => (
    <Task
      key={task.heading}
      task={task}
      index={index}
      url={task.image === null ? undefined : urls.get(task.image)}
    />
  ));
}
