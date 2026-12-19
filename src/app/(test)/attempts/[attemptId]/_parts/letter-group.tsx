"use client";

import { useState, type ReactNode } from "react";

import { FindParagraph, MovedLine } from "@/components/test/heading-parts";
import styles from "@/components/test/heading-parts.module.css";
import { promptIdOf, Question } from "@/components/test/question";
import type { SheetChoice, SheetGroup, SheetQuestion } from "@/modules/attempts";

import type { Answering } from "./question-groups";

/**
 * Matching Information and Matching Features (ticket 07; spec stories 50 to 58): each question
 * chooses one letter from a menu, the device's own, like Matching Headings (design system 10.10;
 * prototype: Reading test `.sel`). Matching Features shows its list once, above its questions;
 * Matching Information's letters are the passage's paragraphs, and beside a chosen one is the way
 * to that paragraph. Where a letter may be used once only, the menu says which question has it,
 * and choosing it again moves it here, saying so (story 57), as a heading moves.
 * A chosen letter is Solvix violet, never green or red (decision 133). Text is shown as typed
 * (DS-23).
 */

export const CHOOSE_LETTER = "Choose a letter";
export const OPTION_LIST = "List of options";

type GroupProps = { readonly group: SheetGroup } & Answering;

/**
 * "B. Dr Ito", "Paragraph B", or a map's plain "B" (ticket 08), and "(used for Question 4)" when
 * a single-use letter is taken.
 */
export function letterWords(
  letter: SheetChoice,
  number: number,
  group: SheetGroup,
  answers: Readonly<Record<number, string>>,
): string {
  const words =
    group.type === "matching_information" || letter.text === letter.id
      ? letter.text
      : `${letter.id}. ${letter.text}`;
  if (group.lettersReusable) return words;
  const taken = group.questions.find(
    (question) => question.number !== number && answers[question.number] === letter.id,
  );
  return taken === undefined ? words : `${words} (used for Question ${String(taken.number)})`;
}

function OptionList({ letters }: { readonly letters: readonly SheetChoice[] }): ReactNode {
  return (
    <ul className={styles["list"]} aria-label={OPTION_LIST}>
      {letters.map((letter) => (
        <li key={letter.id}>
          <span className={styles["text"]}>
            <b>{letter.id}</b> <span>{letter.text}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

/** "Letter A moved here from Question 3." */
export function letterMovedWords(letter: string, from: number): string {
  return `Letter ${letter} moved here from Question ${String(from)}.`;
}

/** The answers to save when a letter is chosen: a single-use letter leaves its other question. */
export function letterChanges(
  number: number,
  letter: string,
  group: SheetGroup,
  answers: Readonly<Record<number, string>>,
): readonly { readonly number: number; readonly value: string }[] {
  const others =
    group.lettersReusable || letter === ""
      ? []
      : group.questions.filter((one) => one.number !== number && answers[one.number] === letter);
  return [...others.map((one) => ({ number: one.number, value: "" })), { number, value: letter }];
}

type Moved = { readonly number: number; readonly words: string } | null;
type RowProps = GroupProps & {
  readonly question: SheetQuestion;
  readonly moved: Moved;
  readonly choose: (number: number, letter: string) => void;
};

function LetterMenu({ group, question, answers, choose }: RowProps): ReactNode {
  const number = question.number;
  const chosen = answers[number] ?? "";
  return (
    <select
      className={styles["menu"]}
      aria-labelledby={promptIdOf(number)}
      value={chosen}
      data-has={chosen === "" ? undefined : ""}
      onChange={(event) => {
        choose(number, event.target.value);
      }}
    >
      <option value="">{CHOOSE_LETTER}</option>
      {(group.letters ?? []).map((letter) => (
        <option key={letter.id} value={letter.id}>
          {letterWords(letter, number, group, answers)}
        </option>
      ))}
    </select>
  );
}

function LetterRow(props: RowProps): ReactNode {
  const { group, question, moved, ...answering } = props;
  const chosen = answering.answers[question.number] ?? "";
  return (
    <Question
      number={question.number}
      prompt={question.prompt}
      flagged={answering.flagged.has(question.number)}
      onFlag={answering.onFlag}
    >
      <LetterMenu {...props} />
      {group.type !== "matching_information" || chosen === "" ? null : (
        <FindParagraph letter={chosen} onFind={answering.findParagraph} />
      )}
      {group.lettersReusable ? null : (
        <MovedLine words={moved?.number === question.number ? moved.words : ""} />
      )}
    </Question>
  );
}

export function LetterGroup({ group, ...answering }: GroupProps): ReactNode {
  const [moved, setMoved] = useState<Moved>(null);
  const choose = (number: number, letter: string): void => {
    const changes = letterChanges(number, letter, group, answering.answers);
    const from = changes.find((change) => change.number !== number);
    setMoved(from === undefined ? null : { number, words: letterMovedWords(letter, from.number) });
    for (const change of changes) answering.onAnswer(change.number, change.value);
  };
  return (
    <>
      {group.type === "matching_features" ? <OptionList letters={group.letters ?? []} /> : null}
      {group.questions.map((question) => (
        <LetterRow
          key={question.number}
          group={group}
          question={question}
          moved={moved}
          choose={choose}
          {...answering}
        />
      ))}
    </>
  );
}
