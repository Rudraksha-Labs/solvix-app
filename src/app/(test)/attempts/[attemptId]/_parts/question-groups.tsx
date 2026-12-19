import type { ReactNode } from "react";

import { AnswerBox } from "@/components/test/answer-box";
import { ChoiceOptions } from "@/components/test/choice-options";
import { Diagram } from "@/components/test/diagram";
import { ChoosePicks } from "@/components/test/choose-picks";
import {
  SentenceWithGap,
  StepsWithGaps,
  SummaryWithGaps,
  TableWithGaps,
  WordBox,
} from "@/components/test/gaps";
import { Question } from "@/components/test/question";
import { ThreeChoices } from "@/components/test/three-choices";
import { TRUE_FALSE, YES_NO } from "@/lib/test-format";
import type { SheetGroup, SheetQuestion } from "@/modules/attempts";

import { HeadingGroup } from "./heading-group";
import { LetterGroup } from "./letter-group";
import styles from "./reading.module.css";
import { groupHeading, limitWords, statesLimit } from "./words";

/**
 * A passage's questions, grouped as in the real exam, each group under its heading and its
 * instruction (story 89; design system 10.10 `.qgroup`). Multiple Choice (story 90), the
 * choices of three (story 91), the gaps (stories 92 and 93), Short Answer's box (ticket 08) and
 * a diagram above its labels' boxes (ticket 09) have their screen parts here;
 * Matching Headings (story 94) is its own group, in heading-group.tsx, and so are Matching
 * Information and Matching Features (ticket 07), in letter-group.tsx; a map's places choose
 * letters there too, under the map (ticket 08). "Choose two" picks boxes (ticket 05); a word list
 * shows once and its gaps become menus (ticket 06); a table and a flow chart hold their gaps
 * (ticket 07). A gap group's word limit is shown with its instruction, in
 * the instruction's own words or, where they do not say it, in a line of its own. All text is
 * shown as typed (DS-23).
 */

export type Answering = {
  readonly answers: Readonly<Record<number, string>>;
  readonly onAnswer: (number: number, value: string) => void;
  readonly flagged: ReadonlySet<number>;
  readonly onFlag: (number: number) => void;
  /** Shows a paragraph of the passage, by its letter (ticket 22). */
  readonly findParagraph: (letter: string) => void;
};

const FIXED: Partial<Record<SheetGroup["type"], readonly string[]>> = {
  true_false_not_given: TRUE_FALSE,
  yes_no_not_given: YES_NO,
};

type PartProps = { readonly group: SheetGroup; readonly question: SheetQuestion } & Answering;

function AnswerPart({ group, question, answers, onAnswer }: PartProps): ReactNode {
  const choose = (value: string): void => {
    onAnswer(question.number, value);
  };
  if (group.choose > 1)
    return (
      <ChoosePicks
        numbers={question.numbers}
        options={question.options ?? []}
        {...{ answers, onAnswer }}
      />
    );
  if (group.type === "short_answer" || group.type === "diagram_label_completion")
    return (
      <AnswerBox
        number={question.number}
        value={answers[question.number]}
        limit={group.wordLimit}
        onAnswer={onAnswer}
      />
    );
  const fixed = FIXED[group.type];
  if (fixed !== undefined)
    return (
      <ThreeChoices
        number={question.number}
        values={fixed}
        chosen={answers[question.number]}
        onChoose={choose}
      />
    );
  return (
    <ChoiceOptions
      number={question.number}
      options={question.options ?? []}
      chosen={answers[question.number]}
      onChoose={choose}
    />
  );
}

type GroupProps = { readonly group: SheetGroup } & Answering;

/** Each question with its own prompt: a choice below it, or its gap inside the sentence. */
function Questions({ group, ...answering }: GroupProps): ReactNode {
  return group.questions.map((question) => (
    <Question
      key={question.number}
      number={question.number}
      prompt={
        group.type === "sentence_completion" ? (
          <SentenceWithGap
            number={question.number}
            sentence={question.prompt ?? ""}
            words={group.wordList}
            {...answering}
          />
        ) : (
          question.prompt
        )
      }
      flagged={answering.flagged.has(question.number)}
      onFlag={answering.onFlag}
    >
      {group.type === "sentence_completion" ? undefined : (
        <AnswerPart group={group} question={question} {...answering} />
      )}
    </Question>
  ));
}

/** A table, a flow chart or a summary: the gaps inside the group's own text (ticket 07). */
function TextGaps({ group, ...answering }: GroupProps): ReactNode {
  const shared = {
    numbers: group.questions.map((question) => question.number),
    words: group.wordList,
    ...answering,
  };
  if (group.table !== null)
    return <TableWithGaps head={group.table.head} rows={group.table.rows} {...shared} />;
  if (group.steps !== null) return <StepsWithGaps steps={group.steps} {...shared} />;
  return <SummaryWithGaps text={group.text ?? ""} {...shared} />;
}

const TEXT_GAPS: ReadonlySet<SheetGroup["type"]> = new Set([
  "summary_completion",
  "table_completion",
  "flow_chart_completion",
]);

function GroupBody({ group, ...answering }: GroupProps): ReactNode {
  if (group.type === "matching_headings") return <HeadingGroup group={group} {...answering} />;
  const picture =
    group.image === null && group.type !== "diagram_label_completion" ? null : (
      <Diagram src={group.image} alt={group.instruction} />
    );
  if (group.letters !== null)
    return (
      <>
        {picture}
        <LetterGroup group={group} {...answering} />
      </>
    );
  return (
    <>
      {picture}
      {group.wordList === null ? null : <WordBox words={group.wordList} />}
      {TEXT_GAPS.has(group.type) ? (
        <TextGaps group={group} {...answering} />
      ) : (
        <Questions group={group} {...answering} />
      )}
    </>
  );
}

function Group({ group, ...answering }: GroupProps): ReactNode {
  const numbers = group.questions.flatMap((question) => question.numbers);
  const limit = group.wordLimit;
  return (
    <section className={styles["group"]} aria-label={groupHeading(numbers, group.type)}>
      <h3>{groupHeading(numbers, group.type)}</h3>
      <p className={styles["instruction"]}>{group.instruction}</p>
      {limit === null || statesLimit(group.instruction, limit) ? null : (
        <p className={styles["limit"]}>{limitWords(limit)}</p>
      )}
      <GroupBody group={group} {...answering} />
    </section>
  );
}

export function QuestionGroups({
  groups,
  ...answering
}: Readonly<{ groups: readonly SheetGroup[] } & Answering>): ReactNode {
  return groups.map((group) => (
    <Group key={group.questions[0]?.number ?? group.instruction} group={group} {...answering} />
  ));
}
