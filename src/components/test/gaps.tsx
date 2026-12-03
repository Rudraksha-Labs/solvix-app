import { Fragment, type ReactNode } from "react";

import { GAP } from "@/lib/test-format";

import { FlagButton } from "./flag-button";
import { GapField } from "./gap-field";
import styles from "./gaps.module.css";
import { questionIdOf } from "./question";

/**
 * The gap Question Types (stories 92 and 93; design system 10.10; prototype: Reading test):
 * Sentence Completion, the gap inside its sentence, and Summary or Note Completion, numbered
 * gaps inside the text with a row of numbered flags under it. Reading and Listening share them.
 * All text is shown as typed (DS-23): it is split around the gaps, never read as HTML.
 */

type Typing = {
  readonly answers: Readonly<Record<number, string>>;
  readonly onAnswer: (number: number, value: string) => void;
};

/** A sentence with its gap where the four underscores are, to use as a question's prompt. */
export function SentenceWithGap({
  number,
  sentence,
  answers,
  onAnswer,
}: Readonly<{ number: number; sentence: string } & Typing>): ReactNode {
  const [before = "", ...rest] = sentence.split(GAP);
  return (
    <span className={styles["sentence"]}>
      {before}
      <GapField number={number} value={answers[number]} onAnswer={onAnswer} />
      {rest.join(GAP)}
    </span>
  );
}

const GAP_MARK = /\{(\d+)\}/;

/** One line of a summary or notes: its words, and a gap for each of its questions' {n}. */
function Line({
  line,
  numbers,
  ...typing
}: Readonly<{ line: string; numbers: ReadonlySet<number> } & Typing>): ReactNode {
  return line.split(GAP_MARK).map((piece, index) => {
    const number = Number(piece);
    if (index % 2 === 0 || !numbers.has(number))
      return <Fragment key={index}>{index % 2 === 0 ? piece : `{${piece}}`}</Fragment>;
    return (
      <span key={index} id={questionIdOf(number)} data-question={number}>
        <GapField
          number={number}
          value={typing.answers[number]}
          onAnswer={typing.onAnswer}
          showNumber
        />
      </span>
    );
  });
}

type SummaryProps = {
  readonly text: string;
  readonly numbers: readonly number[];
  readonly flagged: ReadonlySet<number>;
  readonly onFlag: (number: number) => void;
} & Typing;

export const FLAG_ROW = "Flag:";

/** A summary, notes or form with its numbered gaps, and the flag of each gap under it. */
export function SummaryWithGaps({
  text,
  numbers,
  flagged,
  onFlag,
  ...typing
}: SummaryProps): ReactNode {
  const own = new Set(numbers);
  return (
    <div className={styles["summary"]}>
      <p className={styles["text"]}>
        {text.split("\n").map((line, index) => (
          <Fragment key={index}>
            {index > 0 ? <br /> : null}
            <Line line={line} numbers={own} {...typing} />
          </Fragment>
        ))}
      </p>
      <div className={styles["flags"]}>
        <span aria-hidden="true">{FLAG_ROW}</span>
        {numbers.map((number) => (
          <span key={number} data-question={number}>
            <FlagButton number={number} flagged={flagged.has(number)} onFlag={onFlag} showNumber />
          </span>
        ))}
      </div>
    </div>
  );
}
