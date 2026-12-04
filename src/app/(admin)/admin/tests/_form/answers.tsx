"use client";

import { CircleAlert, Plus, X } from "lucide-react";
import { useState, type ReactNode } from "react";

import { Button } from "@/components/form/button";
import {
  addAnswer,
  chooseAnswer,
  chooseParagraph,
  letterAt,
  removeAnswer,
  romanAt,
  type QuestionAt,
  type WorkQuestion,
} from "@/lib/test-form";

import { Select } from "./bits";
import { useForm } from "./form-context";
import styles from "./form.module.css";

/**
 * The answers of a question: the accepted answers of a completion question as chips, each one
 * that counts as correct (story 217); and for Matching Headings, the paragraph and its heading.
 */

type QuestionProps = {
  readonly at: QuestionAt;
  readonly question: WorkQuestion;
  readonly number: number;
};

const OUTCOME_WORDS = {
  added: "",
  empty: "Type an answer first.",
  twice: "That answer is already accepted.",
} as const;

function AnswerChips({ at, question, number }: Readonly<QuestionProps>): ReactNode {
  const { edit } = useForm();
  if (question.answers.length === 0)
    return (
      <span className={styles["status"]} data-k="warn">
        <CircleAlert aria-hidden="true" />
        No accepted answer yet
      </span>
    );
  return (
    <ul className={styles["answers"]} aria-label={`Accepted answers of question ${String(number)}`}>
      {question.answers.map((answer, index) => (
        <li key={answer}>
          <span>{answer}</span>
          <button
            type="button"
            className={styles["iconBtn"]}
            aria-label={`Remove the accepted answer ${answer}`}
            onClick={() => {
              edit((work) => removeAnswer(work, at, index));
            }}
          >
            <X aria-hidden="true" />
          </button>
        </li>
      ))}
    </ul>
  );
}

type Adding = {
  readonly typed: string;
  readonly setTyped: (typed: string) => void;
  readonly said: string;
  readonly add: () => void;
};

const ANSWER_HINT =
  "Add every answer that counts as correct. Put optional words in brackets, such as (the) harbour.";

type Entry = { readonly typed: string; readonly said: string };

function useAdding(props: Readonly<QuestionProps>): Adding {
  const { work, edit } = useForm();
  const [entry, setEntry] = useState<Entry>({ typed: "", said: "" });
  return {
    ...entry,
    setTyped: (typed) => {
      setEntry((now) => ({ ...now, typed }));
    },
    add: () => {
      const { outcome } = addAnswer(work, props.at, entry.typed, props.question);
      setEntry({ typed: outcome === "added" ? "" : entry.typed, said: OUTCOME_WORDS[outcome] });
      if (outcome === "added")
        edit((now) => addAnswer(now, props.at, entry.typed, props.question).work);
    },
  };
}

function AddAnswer({ number, adding }: Readonly<{ number: number; adding: Adding }>): ReactNode {
  return (
    <div className={styles["addAnswer"]}>
      <input
        className={styles["input"]}
        aria-label={`Another accepted answer for question ${String(number)}`}
        placeholder="Type an answer"
        autoComplete="off"
        value={adding.typed}
        onChange={(event) => {
          adding.setTyped(event.target.value);
        }}
        onKeyDown={(event) => {
          if (event.key !== "Enter") return;
          event.preventDefault();
          adding.add();
        }}
      />
      <Button variant="ghost" small onClick={adding.add}>
        <Plus aria-hidden="true" />
        Add an accepted answer
      </Button>
    </div>
  );
}

/** The accepted answers, and a field to add another (Enter adds it too). */
export function AcceptedAnswers(props: Readonly<QuestionProps>): ReactNode {
  const adding = useAdding(props);
  return (
    <div className={styles["fields"]}>
      <span className={styles["label"]}>Accepted answers</span>
      <AnswerChips {...props} />
      <AddAnswer number={props.number} adding={adding} />
      <span className={styles["hint"]} role="status">
        {adding.said === "" ? ANSWER_HINT : adding.said}
      </span>
    </div>
  );
}

/** A Matching Headings question: which paragraph, and which heading is correct for it. */
export function HeadingAnswer({
  at,
  question,
  paragraphs,
  headings,
}: Readonly<QuestionProps & { paragraphs: number; headings: number }>): ReactNode {
  const { edit } = useForm();
  return (
    <div className={styles["fields"]} data-two="true">
      <Select
        label="Paragraph"
        value={question.source}
        choices={[
          ["", "Choose a paragraph"],
          ...Array.from({ length: paragraphs }, (_, index) => {
            const letter = letterAt(index);
            return [letter, `Paragraph ${letter}`] as const;
          }),
        ]}
        onChoose={(letter) => {
          edit((work) => chooseParagraph(work, at, letter));
        }}
      />
      <Select
        label="The correct heading"
        value={question.answers[0] ?? ""}
        choices={[
          ["", "Choose a heading"],
          ...Array.from(
            { length: headings },
            (_, index) => [romanAt(index), romanAt(index)] as const,
          ),
        ]}
        onChoose={(numeral) => {
          edit((work) => chooseAnswer(work, at, numeral));
        }}
      />
    </div>
  );
}
