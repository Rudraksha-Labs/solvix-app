import type { ReactNode } from "react";

import { ANSWER_MAX } from "@/lib/forms/attempts";

import styles from "./gap-field.module.css";
import { keepInView } from "./keep-in-view";

/**
 * A gap typed into (stories 92 and 93; design system 10.10 `.gap`): an inline field inside the
 * sentence or the text. Filled, it is answered in Solvix violet, never the Module's colour and
 * never green or red (decision 133). No correcting by the phone, and kept in view above the
 * keyboard while typing. What the Student types is saved as typed; the marker tidies it.
 */

export function gapLabel(number: number): string {
  return `Answer to question ${String(number)}`;
}

type GapFieldProps = {
  readonly number: number;
  readonly value: string | undefined;
  readonly onAnswer: (number: number, value: string) => void;
  /** The question's number shown inside an empty gap of a summary. */
  readonly showNumber?: boolean;
  /** A box of its own under its question (Short Answer, a diagram's label), full width. */
  readonly wide?: boolean;
};

export function GapField({ number, value, onAnswer, showNumber, wide }: GapFieldProps): ReactNode {
  const typed = value ?? "";
  return (
    <input
      type="text"
      className={styles["gap"]}
      aria-label={gapLabel(number)}
      placeholder={showNumber === true ? String(number) : undefined}
      value={typed}
      data-has={typed.trim() === "" ? undefined : ""}
      data-wide={wide === true ? "" : undefined}
      maxLength={ANSWER_MAX}
      autoComplete="off"
      autoCapitalize="off"
      autoCorrect="off"
      spellCheck={false}
      enterKeyHint="done"
      onChange={(event) => {
        onAnswer(number, event.target.value);
      }}
      onFocus={(event) => {
        keepInView(event.currentTarget);
      }}
    />
  );
}
