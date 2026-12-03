import { Flag } from "lucide-react";
import type { ReactNode } from "react";

import styles from "./question.module.css";

/**
 * The flag on a question (story 84; design system 10.10 `.flagb`): an outline flag that, pressed,
 * fills in sun on its soft ground. Never red in a running test (DS-10); its label and pressed
 * state say what it is (DS-4).
 */

type FlagButtonProps = {
  readonly number: number;
  readonly flagged: boolean;
  readonly onFlag: (number: number) => void;
  /** Shown beside the flag where several sit together (a summary's gaps, ticket 21). */
  readonly showNumber?: boolean;
};

export function flagLabel(number: number): string {
  return `Flag question ${String(number)} to come back to`;
}

export function FlagButton({ number, flagged, onFlag, showNumber }: FlagButtonProps): ReactNode {
  return (
    <button
      type="button"
      className={styles["flag"]}
      aria-pressed={flagged}
      aria-label={flagLabel(number)}
      onClick={() => {
        onFlag(number);
      }}
    >
      <Flag aria-hidden="true" strokeWidth={2.2} fill={flagged ? "currentColor" : "none"} />
      {showNumber === true ? <span aria-hidden="true">{number}</span> : null}
    </button>
  );
}
