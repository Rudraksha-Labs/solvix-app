"use client";

import { Plus } from "lucide-react";
import { Fragment, type ReactNode } from "react";

import { Button } from "@/components/form/button";
import {
  addHeading,
  addQuestion,
  changeGroupFields,
  changeGroupType,
  changeHeading,
  copyGroup,
  moveGroup,
  removeGroup,
  removeHeading,
  romanAt,
  textWithNumbers,
  textWithOwnGaps,
  type GroupAt,
  type GroupRange,
  type WorkGroup,
} from "@/lib/test-form";

import { IconButton, Select, TextBox, Tools } from "./bits";
import { useForm } from "./form-context";
import { ADD_QUESTION, plural, rangeWords, TYPE_NAMES, TYPES_FOR } from "./form-words";
import styles from "./form.module.css";
import { QuestionRow } from "./question";

/**
 * A question group (stories 216 to 218; design system "The Test form"): one box with an ink rule
 * at its left; its Question Type, instruction and, for completion, the word limit; a summary's
 * text with its gaps, or the list of headings; then its questions as rows.
 */

export type GroupProps = {
  readonly at: GroupAt;
  readonly group: WorkGroup;
  readonly range: GroupRange;
  readonly count: number;
  readonly paragraphs: number;
  readonly problems: readonly string[];
};

const COMPLETION = new Set<WorkGroup["type"]>(["sentence_completion", "summary_completion"]);

function TypeAndLimit({ at, group }: Readonly<GroupProps>): ReactNode {
  const { work, edit } = useForm();
  const types = TYPES_FOR[work.module === "listening" ? "listening" : "reading"];
  return (
    <div className={styles["fields"]} data-two="true">
      <Select
        label="Question Type"
        hint="Changing it keeps each question's words where it can; answers are set again."
        value={group.type}
        choices={types.map((type) => [type, TYPE_NAMES[type]] as const)}
        onChoose={(chosen) => {
          const type = types.find((item) => item === chosen);
          if (type !== undefined) edit((now) => changeGroupType(now, at, type));
        }}
      />
      {COMPLETION.has(group.type) ? (
        <Select
          label="Word limit"
          hint="How many words an answer may have, as the instruction says."
          value={group.wordLimit === null ? "" : String(group.wordLimit)}
          choices={[
            ["", "No limit"],
            ...LIMITS.map((item) => [String(item), plural(item, "word")] as const),
          ]}
          onChoose={(chosen) => {
            const wordLimit = LIMITS.find((item) => String(item) === chosen) ?? null;
            edit((now) => changeGroupFields(now, at, { wordLimit }));
          }}
        />
      ) : null}
    </div>
  );
}

const LIMITS = [1, 2, 3, 4, 5] as const;

/** The summary as Students see it: each gap a numbered box. */
function SummaryPreview({ text, from }: Readonly<{ text: string; from: number }>): ReactNode {
  const pieces = textWithNumbers(text, from).split(/(\{\d+\})/);
  return (
    <div className={styles["preview"]}>
      <span className={styles["eyebrow"]}>As Students see it</span>
      <p className={styles["read"]}>
        {text.trim() === ""
          ? "Nothing yet."
          : pieces.map((piece, index) => {
              const gap = /^\{(\d+)\}$/.exec(piece)?.[1];
              return gap === undefined ? (
                <Fragment key={index}>{piece}</Fragment>
              ) : (
                <span key={index} className={styles["gap"]}>
                  {gap}
                </span>
              );
            })}
      </p>
    </div>
  );
}

function SummaryText({ at, group, range }: Readonly<GroupProps>): ReactNode {
  const { edit } = useForm();
  return (
    <>
      <TextBox
        label="The summary"
        hint={`Type {${String(range.from)}} where gap ${String(range.from)} goes. "Add a gap" puts the next one at the end.`}
        rows={4}
        reading
        value={textWithNumbers(group.text, range.from)}
        onText={(typed) => {
          edit((now) => changeGroupFields(now, at, { text: textWithOwnGaps(typed, range.from) }));
        }}
      />
      <SummaryPreview text={group.text} from={range.from} />
    </>
  );
}

function HeadingRow({
  at,
  index,
  text,
  count,
}: Readonly<{ at: GroupAt; index: number; text: string; count: number }>): ReactNode {
  const { edit } = useForm();
  return (
    <div className={styles["row"]}>
      <b className={styles["letter"]} aria-hidden="true">
        {romanAt(index)}
      </b>
      <input
        className={styles["input"]}
        aria-label={`Heading ${romanAt(index)}`}
        autoComplete="off"
        value={text}
        onChange={(event) => {
          const typed = event.target.value;
          edit((now) => changeHeading(now, at, index, typed));
        }}
      />
      <IconButton
        icon="cross"
        label={`Remove heading ${romanAt(index)}`}
        danger
        disabled={count <= 2}
        onClick={() => {
          edit((now) => removeHeading(now, at, index));
        }}
      />
    </div>
  );
}

function Headings({ at, group }: Readonly<GroupProps>): ReactNode {
  const { edit } = useForm();
  const extra = group.headings.length - group.questions.length;
  return (
    <fieldset className={styles["choices"]}>
      <legend>List of headings</legend>
      {group.headings.map((heading, index) => (
        <HeadingRow
          key={romanAt(index)}
          at={at}
          index={index}
          text={heading}
          count={group.headings.length}
        />
      ))}
      <Button
        variant="ghost"
        small
        className={styles["add"]}
        onClick={() => {
          edit((now) => addHeading(now, at));
        }}
      >
        <Plus aria-hidden="true" />
        Add a heading
      </Button>
      <span className={extra > 0 ? styles["hint"] : styles["warn"]}>
        {plural(group.headings.length, "heading")} for {plural(group.questions.length, "paragraph")}
        .{" "}
        {extra > 0
          ? "The extra ones are as the exam has them."
          : "Give more headings than paragraphs."}
      </span>
    </fieldset>
  );
}

function problemsOf(problems: readonly string[], number: number): readonly string[] {
  return problems.filter((problem) => problem.startsWith(`Question ${String(number)}:`));
}

function Questions(props: Readonly<GroupProps>): ReactNode {
  const { at, group, range } = props;
  return (
    <div className={styles["questions"]}>
      {group.questions.map((question, index) => (
        <QuestionRow
          key={index}
          at={{ ...at, question: index }}
          group={group}
          question={question}
          number={range.from + index}
          paragraphs={props.paragraphs}
          problems={problemsOf(props.problems, range.from + index)}
        />
      ))}
    </div>
  );
}

function GroupHead({ at, group, range, count }: Readonly<GroupProps>): ReactNode {
  const { edit } = useForm();
  return (
    <header className={styles["groupHead"]}>
      <div>
        <h3>{rangeWords(range)}</h3>
        <span className={styles["hint"]}>{TYPE_NAMES[group.type]}</span>
      </div>
      <Tools
        name="this group"
        index={at.group}
        count={count}
        move={(by) => {
          edit((now) => moveGroup(now, at, by));
        }}
        copy={() => {
          edit((now) => copyGroup(now, at));
        }}
        remove={() => {
          edit((now) => removeGroup(now, at));
        }}
      />
    </header>
  );
}

export function GroupBox(props: Readonly<GroupProps>): ReactNode {
  const { edit } = useForm();
  const { at, group, range } = props;
  return (
    <section
      className={styles["group"]}
      id={`group-${String(at.section)}-${String(at.group)}`}
      aria-label={`${rangeWords(range)}, ${TYPE_NAMES[group.type]}`}
    >
      <GroupHead {...props} />
      <TypeAndLimit {...props} />
      <TextBox
        label="Instruction"
        rows={2}
        value={group.instruction}
        onText={(instruction) => {
          edit((now) => changeGroupFields(now, at, { instruction }));
        }}
      />
      {group.type === "summary_completion" ? <SummaryText {...props} /> : null}
      {group.type === "matching_headings" ? <Headings {...props} /> : null}
      <Questions {...props} />
      <Button
        variant="ghost"
        small
        className={styles["add"]}
        onClick={() => {
          edit((now) => addQuestion(now, at));
        }}
      >
        <Plus aria-hidden="true" />
        {ADD_QUESTION[group.type]}
      </Button>
    </section>
  );
}
