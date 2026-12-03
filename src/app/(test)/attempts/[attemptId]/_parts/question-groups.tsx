import type { ReactNode } from "react";

import { ChoiceOptions } from "@/components/test/choice-options";
import { Question } from "@/components/test/question";
import { ThreeChoices } from "@/components/test/three-choices";
import { TRUE_FALSE, YES_NO } from "@/lib/test-format";
import type { SheetGroup, SheetQuestion } from "@/modules/attempts";

import styles from "./reading.module.css";
import { groupHeading, NOT_SHOWN_YET } from "./words";

/**
 * A passage's questions, grouped as in the real exam, each group under its heading and its
 * instruction (story 89; design system 10.10 `.qgroup`). Multiple Choice (story 90) and the
 * choices of three (story 91) have their screen parts here; the gaps and Matching Headings are
 * tickets 21 and 22. All text is shown as typed (DS-23).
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
  return type === "multiple_choice" || FIXED[type] !== undefined;
}

function Group({ group, ...answering }: Readonly<{ group: SheetGroup } & Answering>): ReactNode {
  const numbers = group.questions.map((question) => question.number);
  return (
    <section className={styles["group"]} aria-label={groupHeading(numbers, group.type)}>
      <h3>{groupHeading(numbers, group.type)}</h3>
      <p className={styles["instruction"]}>{group.instruction}</p>
      {shownHere(group.type) ? (
        group.questions.map((question) => (
          <Question
            key={question.number}
            number={question.number}
            prompt={question.prompt ?? ""}
            flagged={answering.flagged.has(question.number)}
            onFlag={answering.onFlag}
          >
            <AnswerPart group={group} question={question} {...answering} />
          </Question>
        ))
      ) : (
        <p className={styles["later"]}>{NOT_SHOWN_YET}</p>
      )}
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
