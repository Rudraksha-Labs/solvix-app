"use client";

import { Plus } from "lucide-react";
import { useState, type ReactNode } from "react";

import { Button } from "@/components/form/button";
import {
  addGroup,
  changeParagraphs,
  changePassage,
  insertAt,
  letterAt,
  moveAt,
  removeAt,
  type FormType,
  type GroupRange,
  type WorkGroup,
  type WorkPassage,
} from "@/lib/test-form";

import { Select, TextInput, Tools } from "./bits";
import { useForm } from "./form-context";
import { rangeWords, TYPE_NAMES, TYPES_FOR } from "./form-words";
import styles from "./form.module.css";
import { GroupBox } from "./group";

/**
 * A Reading passage (stories 216 and 217): its title and paragraphs, lettered in order, added,
 * moved and removed; then its question groups. A Listening part shares the groups.
 */

type GroupsProps = {
  readonly section: number;
  readonly groups: readonly WorkGroup[];
  readonly ranges: readonly GroupRange[];
  readonly paragraphs: number;
  readonly problems: readonly string[];
};

function AddGroup({ section }: Readonly<{ section: number }>): ReactNode {
  const { work, edit } = useForm();
  const types = TYPES_FOR[work.module === "listening" ? "listening" : "reading"];
  const [type, setType] = useState<FormType>("multiple_choice");
  return (
    <div className={styles["addAnswer"]}>
      <Select
        label="Question Type of the new group"
        value={type}
        choices={types.map((item) => [item, TYPE_NAMES[item]] as const)}
        onChoose={(chosen) => {
          setType(types.find((item) => item === chosen) ?? "multiple_choice");
        }}
      />
      <Button
        variant="ink"
        small
        className={styles["add"]}
        onClick={() => {
          edit((now) => addGroup(now, section, type));
        }}
      >
        <Plus aria-hidden="true" />
        Add a question group
      </Button>
    </div>
  );
}

/** "Questions 1 to 13" for the whole passage or part. */
function spanOf(ranges: readonly GroupRange[]): GroupRange | undefined {
  const first = ranges[0];
  const last = ranges.at(-1);
  return first === undefined || last === undefined ? undefined : { from: first.from, to: last.to };
}

/** The question groups of one passage or part. */
export function Groups(props: Readonly<GroupsProps>): ReactNode {
  const { section, groups, ranges } = props;
  return (
    <div className={styles["stack"]}>
      <div className={styles["sub"]}>
        <h2>Question groups</h2>
        <span className={styles["hint"]}>{rangeWords(spanOf(ranges))}</span>
      </div>
      {groups.map((group, index) => (
        <GroupBox
          key={index}
          at={{ section, group: index }}
          group={group}
          range={ranges[index] ?? { from: 1, to: 0 }}
          count={groups.length}
          paragraphs={props.paragraphs}
          problems={props.problems}
        />
      ))}
      {groups.length === 0 ? <p className={styles["hint"]}>No question groups yet.</p> : null}
      <AddGroup section={section} />
    </div>
  );
}

type ParagraphsChange = (change: (paragraphs: readonly string[]) => string[]) => void;

function useParagraphs(section: number): ParagraphsChange {
  const { edit } = useForm();
  return (change) => {
    edit((work) => changeParagraphs(work, section, change));
  };
}

function Paragraph({
  section,
  index,
  count,
  text,
}: Readonly<{ section: number; index: number; count: number; text: string }>): ReactNode {
  const change = useParagraphs(section);
  const letter = letterAt(index);
  return (
    <div className={styles["row"]}>
      <b className={styles["letter"]} aria-hidden="true">
        {letter}
      </b>
      <textarea
        className={`${styles["input"] ?? ""} ${styles["read"] ?? ""}`}
        rows={3}
        aria-label={`Paragraph ${letter}`}
        value={text}
        onChange={(event) => {
          const typed = event.target.value;
          change((paragraphs) => paragraphs.map((item, at) => (at === index ? typed : item)));
        }}
      />
      <Tools
        name={`paragraph ${letter}`}
        index={index}
        count={count}
        move={(by) => {
          change((paragraphs) => moveAt(paragraphs, index, by));
        }}
        remove={() => {
          change((paragraphs) => removeAt(paragraphs, index));
        }}
      />
    </div>
  );
}

function Paragraphs({
  section,
  paragraphs,
}: Readonly<{ section: number; paragraphs: readonly string[] }>): ReactNode {
  const change = useParagraphs(section);
  return (
    <div className={styles["rows"]}>
      <span className={styles["label"]}>Paragraphs</span>
      {paragraphs.map((text, index) => (
        <Paragraph
          key={index}
          section={section}
          index={index}
          count={paragraphs.length}
          text={text}
        />
      ))}
      {paragraphs.length === 0 ? <p className={styles["hint"]}>No paragraphs yet.</p> : null}
      <Button
        variant="ghost"
        small
        className={styles["add"]}
        onClick={() => {
          change((now) => insertAt(now, now.length, ""));
        }}
      >
        <Plus aria-hidden="true" />
        Add a paragraph
      </Button>
    </div>
  );
}

export function PassageEditor({
  section,
  passage,
  ranges,
  problems,
}: Readonly<{
  section: number;
  passage: WorkPassage;
  ranges: readonly GroupRange[];
  problems: readonly string[];
}>): ReactNode {
  const { edit } = useForm();
  return (
    <>
      <div className={styles["card"]} id={`section-${String(section)}`}>
        <TextInput
          label="Title of the passage"
          value={passage.title}
          onText={(title) => {
            edit((work) => changePassage(work, section, (found) => ({ ...found, title })));
          }}
        />
        <Paragraphs section={section} paragraphs={passage.paragraphs} />
      </div>
      <Groups
        section={section}
        groups={passage.groups}
        ranges={ranges}
        paragraphs={passage.paragraphs.length}
        problems={problems}
      />
    </>
  );
}
