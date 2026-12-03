import type { ReactNode } from "react";

import { ChoiceOptions } from "@/components/test/choice-options";
import { SentenceWithGap, SummaryWithGaps } from "@/components/test/gaps";
import { Question } from "@/components/test/question";
import { ThreeChoices } from "@/components/test/three-choices";
import { TRUE_FALSE, YES_NO } from "@/lib/test-format";
import type { SheetGroup, SheetQuestion } from "@/modules/attempts";

import styles from "./reading.module.css";
import { groupHeading, limitWords, NOT_SHOWN_YET, statesLimit } from "./words";

/**
 * A passage's questions, grouped as in the real exam, each group under its heading and its
 * instruction (story 89; design system 10.10 `.qgroup`). Multiple Choice (story 90), the
 * choices of three (story 91) and the gaps (stories 92 and 93) have their screen parts here;
 * Matching Headings is ticket 22's. A gap group's word limit is shown with its instruction, in
 * the instruction's own words or, where they do not say it, in a line of its own. All text is
 * shown as typed (DS-23).
 */

export type Answering = {
  readonly answers: Readonly<Record<number, string>>;
  readonly onAnswer: (number: number, value: string) => void;
  readonly flagged: ReadonlySet<number>;
  readonly onFlag: (number: number) => void;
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

/** Whether this screen can show a group's Question Type yet. */
export function shownHere(type: SheetGroup["type"]): boolean {
  return (
    type === "multiple_choice" ||
    type === "sentence_completion" ||
    type === "summary_completion" ||
    FIXED[type] !== undefined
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

function GroupBody({ group, ...answering }: GroupProps): ReactNode {
  if (!shownHere(group.type)) return <p className={styles["later"]}>{NOT_SHOWN_YET}</p>;
  if (group.type !== "summary_completion") return <Questions group={group} {...answering} />;
  return (
    <SummaryWithGaps
      text={group.text ?? ""}
      numbers={group.questions.map((question) => question.number)}
      {...answering}
    />
  );
}

function Group({ group, ...answering }: GroupProps): ReactNode {
  const numbers = group.questions.map((question) => question.number);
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
