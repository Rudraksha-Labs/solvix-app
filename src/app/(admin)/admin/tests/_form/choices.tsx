"use client";

import { Plus } from "lucide-react";
import type { ReactNode } from "react";

import { Button } from "@/components/form/button";
import {
  addOption,
  changeOption,
  changeWhyNot,
  chooseAnswer,
  letterAt,
  OPTIONS_MAX,
  OPTIONS_MIN,
  removeOption,
  toggleAnswer,
  type QuestionAt,
  type WorkQuestion,
} from "@/lib/test-form";
import { TRUE_FALSE, YES_NO } from "@/lib/test-format";

import { IconButton, TextInput } from "./bits";
import { useForm } from "./form-context";
import styles from "./form.module.css";

/**
 * The choices of a question (stories 217 and 218): a Multiple Choice question's options with the
 * correct one marked, or the three fixed choices of True / False / Not Given and Yes / No / Not
 * Given; then, folded, why each wrong choice is wrong (shown to Max, optional).
 */

type QuestionProps = {
  readonly at: QuestionAt;
  readonly question: WorkQuestion;
  readonly number: number;
  /** How many options are correct: 1, or 2 or 3 for "choose two" (ticket 05). */
  readonly choose?: number;
};

type OptionProps = QuestionProps & { readonly index: number };

function CorrectRadio({ at, question, number, index, choose }: Readonly<OptionProps>): ReactNode {
  const { edit } = useForm();
  const letter = letterAt(index);
  const many = (choose ?? 1) > 1;
  return (
    <label className={styles["radio"]}>
      <input
        type={many ? "checkbox" : "radio"}
        name={`correct-${String(number)}`}
        checked={many ? question.answers.includes(letter) : question.answers[0] === letter}
        onChange={() => {
          edit((work) =>
            many ? toggleAnswer(work, at, letter, choose ?? 1) : chooseAnswer(work, at, letter),
          );
        }}
        aria-label={`Option ${letter} is correct`}
      />
      <b aria-hidden="true">{letter}</b>
    </label>
  );
}

function OptionRow(props: Readonly<OptionProps>): ReactNode {
  const { edit } = useForm();
  const { at, question, number, index } = props;
  return (
    <div className={styles["row"]}>
      <CorrectRadio {...props} />
      <input
        className={styles["input"]}
        aria-label={`Option ${letterAt(index)} of question ${String(number)}`}
        autoComplete="off"
        value={question.options[index]?.text ?? ""}
        onChange={(event) => {
          const text = event.target.value;
          edit((work) => changeOption(work, at, index, { text }));
        }}
      />
      <IconButton
        icon="cross"
        label={`Remove option ${letterAt(index)} of question ${String(number)}`}
        danger
        disabled={question.options.length <= OPTIONS_MIN}
        onClick={() => {
          edit((work) => removeOption(work, at, index));
        }}
      />
    </div>
  );
}

export function OptionsField(props: Readonly<QuestionProps>): ReactNode {
  const { edit } = useForm();
  const { at, question } = props;
  return (
    <fieldset className={styles["choices"]}>
      <legend>
        {(props.choose ?? 1) > 1
          ? `Options. Mark the ${String(props.choose)} correct ones.`
          : "Options. Mark the correct one."}
      </legend>
      {question.options.map((_, index) => (
        <OptionRow key={letterAt(index)} {...props} index={index} />
      ))}
      {question.options.length < OPTIONS_MAX ? (
        <Button
          variant="ghost"
          small
          className={styles["add"]}
          onClick={() => {
            edit((work) => addOption(work, at));
          }}
        >
          <Plus aria-hidden="true" />
          Add an option
        </Button>
      ) : null}
    </fieldset>
  );
}

/** Why each wrong option of a Multiple Choice question is wrong. */
export function OptionReasons({ at, question }: Readonly<QuestionProps>): ReactNode {
  const { edit } = useForm();
  return question.options.map((option, index) =>
    question.answers.includes(letterAt(index)) ? null : (
      <TextInput
        key={letterAt(index)}
        label={`Why ${letterAt(index)} is wrong`}
        placeholder="Can be left empty"
        value={option.whyNot}
        onText={(whyNot) => {
          edit((work) => changeOption(work, at, index, { whyNot }));
        }}
      />
    ),
  );
}

/** The three choices of True / False / Not Given or Yes / No / Not Given. */
export function choicesOf(type: string): readonly string[] {
  return type === "yes_no_not_given" ? YES_NO : TRUE_FALSE;
}

export function FixedChoices({
  at,
  question,
  number,
  choices,
}: Readonly<QuestionProps & { choices: readonly string[] }>): ReactNode {
  const { edit } = useForm();
  return (
    <fieldset className={styles["choices"]}>
      <legend>The correct answer</legend>
      <div className={styles["segment"]}>
        {choices.map((choice) => (
          <label key={choice}>
            <input
              type="radio"
              name={`fixed-${String(number)}`}
              checked={question.answers[0] === choice}
              onChange={() => {
                edit((work) => chooseAnswer(work, at, choice));
              }}
            />
            {choice}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** Why each wrong one of the three fixed choices is wrong. */
export function FixedReasons({
  at,
  question,
  choices,
}: Readonly<QuestionProps & { choices: readonly string[] }>): ReactNode {
  const { edit } = useForm();
  const wrong = choices.filter((choice) => choice !== question.answers[0]);
  return wrong.map((choice) => (
    <TextInput
      key={choice}
      label={`Why ${choice} is wrong`}
      placeholder="Can be left empty"
      value={question.whyNot[keyOf(choice)] ?? ""}
      onText={(reason) => {
        edit((work) => changeWhyNot(work, at, choice, reason));
      }}
    />
  ));
}

const FIXED = ["TRUE", "FALSE", "YES", "NO", "NOT GIVEN"] as const;

function keyOf(choice: string): (typeof FIXED)[number] {
  return FIXED.find((item) => item === choice) ?? "NOT GIVEN";
}
