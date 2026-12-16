"use client";

import { Plus } from "lucide-react";
import { Fragment, type ReactNode } from "react";

import { Button } from "@/components/form/button";
import {
  numbersPerQuestion,
  addQuestion,
  changeGroupFields,
  changeGroupType,
  copyGroup,
  moveGroup,
  removeGroup,
  textWithNumbers,
  textWithOwnGaps,
  type GroupAt,
  type GroupRange,
  type WorkGroup,
} from "@/lib/test-form";

import { Select, TextBox, Tools } from "./bits";
import { useForm } from "./form-context";
import { DiagramPicture } from "./diagram";
import { ADD_QUESTION, plural, rangeWords, TYPE_NAMES, TYPES_FOR } from "./form-words";
import styles from "./form.module.css";
import { Headings } from "./headings";
import { ChooseCount, StepsEditor, TableEditor, WordListEditor } from "./later-parts";
import { MatchingList, ReusableLetters } from "./matching";
import { QuestionRow } from "./question";

/**
 * A question group (stories 216 to 218; design system "The Test form"): one box with an ink rule
 * at its left; its Question Type, instruction and, where answers are typed, the word limit; a
 * summary's text with its gaps, the list of headings, a Matching Features list and whether a
 * letter may be used again, or a diagram; then its questions as rows.
 */

export type GroupProps = {
  readonly at: GroupAt;
  readonly group: WorkGroup;
  readonly range: GroupRange;
  readonly count: number;
  readonly paragraphs: number;
  readonly problems: readonly string[];
};

/** The Question Types whose answers are typed, within a word limit. */
const LIMITED = new Set<WorkGroup["type"]>([
  "sentence_completion",
  "summary_completion",
  "short_answer",
  "diagram_label_completion",
  "table_completion",
  "flow_chart_completion",
]);

function TypeAndLimit(props: Readonly<GroupProps>): ReactNode {
  const { at, group } = props;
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
      {LIMITED.has(group.type) ? (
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
      {group.type === "multiple_choice" ? <ChooseCount {...props} /> : null}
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

function problemsOf(problems: readonly string[], number: number): readonly string[] {
  return problems.filter((problem) => problem.startsWith(`Question ${String(number)}:`));
}

function Questions(props: Readonly<GroupProps>): ReactNode {
  const { at, group, range } = props;
  const step = numbersPerQuestion(group);
  return (
    <div className={styles["questions"]}>
      {group.questions.map((question, index) => (
        <QuestionRow
          key={index}
          at={{ ...at, question: index }}
          group={group}
          question={question}
          number={range.from + index * step}
          paragraphs={props.paragraphs}
          problems={problemsOf(props.problems, range.from + index * step)}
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

/** A table, a flow chart or a summary, then its word list (tickets 06 and 07). */
function GapText(props: Readonly<GroupProps>): ReactNode {
  const { type } = props.group;
  return (
    <>
      {type === "summary_completion" ? <SummaryText {...props} /> : null}
      {type === "table_completion" ? <TableEditor {...props} /> : null}
      {type === "flow_chart_completion" ? <StepsEditor {...props} /> : null}
      <WordListEditor {...props} />
    </>
  );
}

const GAP_TEXT = new Set<WorkGroup["type"]>([
  "sentence_completion",
  "summary_completion",
  "table_completion",
  "flow_chart_completion",
]);

/** What a group of this Question Type has besides its instruction and questions. */
function OwnParts(props: Readonly<GroupProps>): ReactNode {
  const { type } = props.group;
  if (GAP_TEXT.has(type)) return <GapText {...props} />;
  if (type === "matching_headings") return <Headings {...props} />;
  if (type === "diagram_label_completion") return <DiagramPicture {...props} />;
  if (type === "matching_information") return <ReusableLetters {...props} />;
  if (type === "map_labelling")
    return (
      <>
        <DiagramPicture {...props} noun="map" />
        <MatchingList {...props} />
        <ReusableLetters {...props} />
      </>
    );
  if (type !== "matching_features") return null;
  return (
    <>
      <MatchingList {...props} />
      <ReusableLetters {...props} />
    </>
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
      <OwnParts {...props} />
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
