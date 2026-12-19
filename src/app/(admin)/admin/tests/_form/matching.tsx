"use client";

import { Plus } from "lucide-react";
import type { ReactNode } from "react";

import { Button } from "@/components/form/button";
import {
  addGroupOption,
  changeGroupFields,
  changeGroupOption,
  changeWhyNot,
  chooseAnswer,
  letterAt,
  removeGroupOption,
  type GroupAt,
  type QuestionAt,
  type WorkGroup,
  type WorkQuestion,
} from "@/lib/test-form";

import { IconButton, Select, TextInput } from "./bits";
import { useForm } from "./form-context";
import { plural } from "./form-words";
import styles from "./form.module.css";

/**
 * Matching Information and Matching Features (story 81; README 7.5 and 7.6): the list a Matching
 * Features group matches against, lettered A, B, C; whether a letter may be used more than once;
 * each question's correct letter; and, folded, why a tempting wrong letter is wrong (shown to Max).
 * Matching Information's letters are the passage's paragraphs, so it has no list of its own.
 */

/** The fewest items a Matching Features list has (README 7.6). */
const LIST_MIN = 3;

export type Letter = { readonly letter: string; readonly name: string };

/** The letters a question of this group may answer, with what each is called. */
export function lettersOf(group: WorkGroup, paragraphs: number): readonly Letter[] {
  if (group.type === "matching_information")
    return Array.from({ length: paragraphs }, (_, index) => {
      const letter = letterAt(index);
      return { letter, name: `Paragraph ${letter}` };
    });
  return group.options.map((text, index) => {
    const letter = letterAt(index);
    return { letter, name: text.trim() === "" ? letter : `${letter}: ${text}` };
  });
}

type GroupPart = { readonly at: GroupAt; readonly group: WorkGroup };

function ListRow({
  at,
  index,
  text,
  count,
}: Readonly<{ at: GroupAt; index: number; text: string; count: number }>): ReactNode {
  const { edit } = useForm();
  const letter = letterAt(index);
  return (
    <div className={styles["row"]}>
      <b className={styles["letter"]} aria-hidden="true">
        {letter}
      </b>
      <input
        className={styles["input"]}
        aria-label={`Item ${letter} of the list`}
        autoComplete="off"
        value={text}
        onChange={(event) => {
          const typed = event.target.value;
          edit((now) => changeGroupOption(now, at, index, typed));
        }}
      />
      <IconButton
        icon="cross"
        label={`Remove item ${letter} of the list`}
        danger
        disabled={count <= LIST_MIN}
        onClick={() => {
          edit((now) => removeGroupOption(now, at, index));
        }}
      />
    </div>
  );
}

/** Matching Features: the people, places or dates the statements are matched to. */
export function MatchingList({ at, group }: Readonly<GroupPart>): ReactNode {
  const { edit } = useForm();
  return (
    <fieldset className={styles["choices"]}>
      <legend>The list to match against</legend>
      {group.options.map((text, index) => (
        <ListRow
          key={letterAt(index)}
          at={at}
          index={index}
          text={text}
          count={group.options.length}
        />
      ))}
      <Button
        variant="ghost"
        small
        className={styles["add"]}
        onClick={() => {
          edit((now) => addGroupOption(now, at));
        }}
      >
        <Plus aria-hidden="true" />
        Add an item
      </Button>
      <span className={styles["hint"]}>
        {plural(group.options.length, "item")}, such as people, places or dates. Removing one moves
        the later letters up.
      </span>
    </fieldset>
  );
}

/** Whether a letter may be the answer to more than one question. */
export function ReusableLetters({ at, group }: Readonly<GroupPart>): ReactNode {
  const { edit } = useForm();
  const name = `reusable-${String(at.section)}-${String(at.group)}`;
  const choices = [
    [false, "Each letter once"],
    [true, "A letter may be used more than once"],
  ] as const;
  return (
    <fieldset className={styles["choices"]}>
      <legend>Using the letters</legend>
      <div className={styles["segment"]}>
        {choices.map(([reusable, words]) => (
          <label key={words}>
            <input
              type="radio"
              name={name}
              checked={group.optionsReusable === reusable}
              onChange={() => {
                edit((now) => changeGroupFields(now, at, { optionsReusable: reusable }));
              }}
            />
            {words}
          </label>
        ))}
      </div>
      <span className={styles["hint"]}>Say the same in the instruction.</span>
    </fieldset>
  );
}

type LetterProps = {
  readonly at: QuestionAt;
  readonly question: WorkQuestion;
  readonly letters: readonly Letter[];
};

/** A question's correct letter: a paragraph's, or an item's of the list. */
export function LetterAnswer({ at, question, letters }: Readonly<LetterProps>): ReactNode {
  const { edit } = useForm();
  return (
    <Select
      label="The correct letter"
      value={question.answers[0] ?? ""}
      choices={[
        ["", letters.length === 0 ? "Add paragraphs or items first" : "Choose a letter"],
        ...letters.map((item) => [item.letter, item.name] as const),
      ]}
      onChoose={(letter) => {
        if (letter !== "") edit((work) => chooseAnswer(work, at, letter));
      }}
    />
  );
}

/** Why each wrong letter is wrong; any may be left empty. */
export function LetterReasons({ at, question, letters }: Readonly<LetterProps>): ReactNode {
  const { edit } = useForm();
  return letters
    .filter((item) => item.letter !== question.answers[0])
    .map((item) => (
      <TextInput
        key={item.letter}
        label={`Why ${item.letter} is wrong`}
        placeholder="Can be left empty"
        value={question.whyNot[item.letter] ?? ""}
        onText={(reason) => {
          edit((work) => changeWhyNot(work, at, item.letter, reason));
        }}
      />
    ));
}
