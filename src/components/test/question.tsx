import type { ReactNode } from "react";

import { FlagButton } from "./flag-button";
import styles from "./question.module.css";

/**
 * One question in a running test (design system 10.10 `.q`): its number, the prompt, the flag at
 * the end, and its answer part below. Reading and Listening share it. The prompt is shown as
 * typed (DS-23); the answer part names itself by the prompt's id (`promptIdOf`). A sentence with
 * its gap inside (ticket 21) is the prompt itself, with no answer part below.
 */

export function promptIdOf(number: number): string {
  return `q-${String(number)}-prompt`;
}

export function questionIdOf(number: number): string {
  return `q-${String(number)}`;
}

type QuestionProps = {
  readonly number: number;
  readonly prompt: ReactNode;
  readonly flagged: boolean;
  readonly onFlag: (number: number) => void;
  readonly children?: ReactNode;
};

export function Question({ number, prompt, flagged, onFlag, children }: QuestionProps): ReactNode {
  return (
    <div className={styles["question"]} id={questionIdOf(number)} data-question={number}>
      <span className={styles["number"]} aria-hidden="true">
        {number}
      </span>
      <p className={styles["prompt"]} id={promptIdOf(number)}>
        <span className="sr-only">Question {number}: </span>
        {prompt}
      </p>
      <FlagButton number={number} flagged={flagged} onFlag={onFlag} />
      {children === undefined ? null : <div className={styles["answer"]}>{children}</div>}
    </div>
  );
}
