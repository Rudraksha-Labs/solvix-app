import type { ReactNode } from "react";

import { TextArea } from "@/components/form/text-area";
import {
  SCREENSHOT_ACCEPT,
  SCREENSHOT_HINT,
  SUBJECT_WORDS,
  SUPPORT_SUBJECTS,
  TEXT_MAX,
  type SupportSubject,
} from "@/lib/forms/support";

import styles from "./help.module.css";
import { HELP_WORDS } from "./words";

/**
 * The fields of "Report a problem" (story 166; design system 10.4 and 10.19): what it is about as
 * chips, what happened, the question on a Result, and the screenshot with its kinds and limit.
 */

export type Problems = {
  readonly subject?: string;
  readonly text?: string;
  readonly file?: string;
  readonly form?: string;
};

function Optional(): ReactNode {
  return <span className={styles["opt"]}> {HELP_WORDS.optional}</span>;
}

export function SubjectChips({
  chosen,
  problem,
  choose,
}: Readonly<{
  chosen: SupportSubject | null;
  problem: string | undefined;
  choose: (subject: SupportSubject) => void;
}>): ReactNode {
  return (
    <fieldset
      className={styles["subs"]}
      aria-describedby={problem === undefined ? undefined : "hp-subject-error"}
    >
      <legend>{HELP_WORDS.about}</legend>
      <div className={styles["chips"]}>
        {SUPPORT_SUBJECTS.map((subject) => (
          <label key={subject} className={styles["chip"]}>
            <input
              type="radio"
              name="hp-subject"
              value={subject}
              checked={chosen === subject}
              onChange={() => {
                choose(subject);
              }}
            />
            <span>{SUBJECT_WORDS[subject]}</span>
          </label>
        ))}
      </div>
      {problem === undefined ? null : (
        <span id="hp-subject-error" className={styles["err"]}>
          {problem}
        </span>
      )}
    </fieldset>
  );
}

export function WhatHappened({
  text,
  problem,
  write,
}: Readonly<{
  text: string;
  problem: string | undefined;
  write: (text: string) => void;
}>): ReactNode {
  return (
    <TextArea
      id="hp-text"
      label={HELP_WORDS.happened}
      rows={4}
      maxLength={TEXT_MAX}
      placeholder={HELP_WORDS.happenedHint}
      value={text}
      error={problem}
      onChange={(event) => {
        write(event.currentTarget.value);
      }}
    />
  );
}

export function QuestionChoice({
  questions,
  chosen,
  choose,
}: Readonly<{ questions: number; chosen: string; choose: (value: string) => void }>): ReactNode {
  return (
    <div className={styles["field"]}>
      <label htmlFor="hp-question">
        {HELP_WORDS.question}
        <Optional />
      </label>
      <select
        id="hp-question"
        className={styles["select"]}
        value={chosen}
        onChange={(event) => {
          choose(event.currentTarget.value);
        }}
      >
        <option value="">{HELP_WORDS.notOne}</option>
        {Array.from({ length: questions }, (_, index) => (
          <option key={index} value={String(index + 1)}>
            Question {index + 1}
          </option>
        ))}
      </select>
    </div>
  );
}

export function ScreenshotField({
  problem,
  pick,
}: Readonly<{ problem: string | undefined; pick: (file: File | null) => void }>): ReactNode {
  const invalid = problem !== undefined;
  return (
    <div className={styles["field"]}>
      <label htmlFor="hp-file">
        {HELP_WORDS.screenshot}
        <Optional />
      </label>
      <input
        id="hp-file"
        className={styles["file"]}
        type="file"
        accept={SCREENSHOT_ACCEPT}
        aria-invalid={invalid ? "true" : undefined}
        aria-describedby={invalid ? "hp-file-error" : "hp-file-hint"}
        onChange={(event) => {
          pick(event.currentTarget.files?.[0] ?? null);
        }}
      />
      <span id="hp-file-hint" className={styles["hint"]}>
        {SCREENSHOT_HINT}
      </span>
      {invalid ? (
        <span id="hp-file-error" className={styles["err"]}>
          {problem}
        </span>
      ) : null}
    </div>
  );
}
