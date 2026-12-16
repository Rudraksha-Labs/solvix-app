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
  /** The group's word list, when its gaps are chosen from one (ticket 06). */
  readonly words?: readonly { readonly id: string; readonly text: string }[] | null;
};

/** A sentence with its gap where the four underscores are, to use as a question's prompt. */
export function SentenceWithGap({
  number,
  sentence,
  answers,
  onAnswer,
  words,
}: Readonly<{ number: number; sentence: string } & Typing>): ReactNode {
  const [before = "", ...rest] = sentence.split(GAP);
  return (
    <span className={styles["sentence"]}>
      {before}
      <GapField number={number} value={answers[number]} onAnswer={onAnswer} words={words} />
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
          words={typing.words}
          showNumber
        />
      </span>
    );
  });
}

type Flags = {
  readonly numbers: readonly number[];
  readonly flagged: ReadonlySet<number>;
  readonly onFlag: (number: number) => void;
};

type SummaryProps = { readonly text: string } & Flags & Typing;

export const FLAG_ROW = "Flag:";

/** The flag of each gap, in a row under the text, table or flow chart. */
function FlagRow({ numbers, flagged, onFlag }: Readonly<Flags>): ReactNode {
  return (
    <div className={styles["flags"]}>
      <span aria-hidden="true">{FLAG_ROW}</span>
      {numbers.map((number) => (
        <span key={number} data-question={number}>
          <FlagButton number={number} flagged={flagged.has(number)} onFlag={onFlag} showNumber />
        </span>
      ))}
    </div>
  );
}

export const WORD_BOX = "Words to choose from";

/** A group's word list (ticket 06), once above its gaps: each word with its letter. */
export function WordBox({
  words,
}: Readonly<{ words: readonly { readonly id: string; readonly text: string }[] }>): ReactNode {
  return (
    <ul className={styles["words"]} aria-label={WORD_BOX}>
      {words.map((word) => (
        <li key={word.id}>
          <b>{word.id}</b> <span>{word.text}</span>
        </li>
      ))}
    </ul>
  );
}

export const TABLE_LABEL = "Table to complete";

/** One row of a table: column titles in the head, cells below, each with its gaps. */
function Row({
  cells,
  head,
  numbers,
  ...typing
}: Readonly<
  { cells: readonly string[]; head?: boolean; numbers: ReadonlySet<number> } & Typing
>): ReactNode {
  return (
    <tr>
      {cells.map((cell, index) =>
        head === true ? (
          <th key={index} scope="col">
            <Line line={cell} numbers={numbers} {...typing} />
          </th>
        ) : (
          <td key={index}>
            <Line line={cell} numbers={numbers} {...typing} />
          </td>
        ),
      )}
    </tr>
  );
}

/**
 * A table with gaps in its cells (ticket 07). It scrolls inside its own frame on a narrow
 * screen, so the page never scrolls sideways.
 */
export function TableWithGaps({
  head,
  rows,
  numbers,
  flagged,
  onFlag,
  ...typing
}: Readonly<
  { head: readonly string[]; rows: readonly (readonly string[])[] } & Flags & Typing
>): ReactNode {
  const own = new Set(numbers);
  return (
    <div className={styles["summary"]}>
      <div className={styles["tableFrame"]} role="region" aria-label={TABLE_LABEL} tabIndex={0}>
        <table className={styles["table"]}>
          <thead>
            <Row cells={head} head numbers={own} {...typing} />
          </thead>
          <tbody>
            {rows.map((row, place) => (
              <Row key={place} cells={row} numbers={own} {...typing} />
            ))}
          </tbody>
        </table>
      </div>
      <FlagRow numbers={numbers} flagged={flagged} onFlag={onFlag} />
    </div>
  );
}

/** A flow chart's steps in order, one under the other, each with its gaps (ticket 07). */
export function StepsWithGaps({
  steps,
  numbers,
  flagged,
  onFlag,
  ...typing
}: Readonly<{ steps: readonly string[] } & Flags & Typing>): ReactNode {
  const own = new Set(numbers);
  return (
    <div className={styles["summary"]}>
      <ol className={styles["steps"]}>
        {steps.map((step, index) => (
          <li key={index}>
            <Line line={step} numbers={own} {...typing} />
          </li>
        ))}
      </ol>
      <FlagRow numbers={numbers} flagged={flagged} onFlag={onFlag} />
    </div>
  );
}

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
      <FlagRow numbers={numbers} flagged={flagged} onFlag={onFlag} />
    </div>
  );
}
