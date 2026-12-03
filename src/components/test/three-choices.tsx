import type { ReactNode } from "react";

import styles from "./choice-options.module.css";
import { promptIdOf } from "./question";

/**
 * A choice of three (story 91; design system 10.10 `.tfng`): True / False / Not given, or Yes /
 * No / Not given, in three equal columns with no radio circle. The one chosen is Solvix violet
 * with a tick (a shape, not only colour; DS-4 and DS-10). The value saved is the Standard Test
 * Format's own ("TRUE", "NOT GIVEN"); the words shown are in sentence case.
 */

type ThreeChoicesProps = {
  readonly number: number;
  readonly values: readonly string[];
  readonly chosen: string | undefined;
  readonly onChoose: (value: string) => void;
};

/** "NOT GIVEN" shown as "Not given". */
export function choiceWords(value: string): string {
  const lower = value.toLowerCase();
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

export function ThreeChoices({ number, values, chosen, onChoose }: ThreeChoicesProps): ReactNode {
  return (
    <div
      className={`${styles["options"] ?? ""} ${styles["three"] ?? ""}`}
      role="radiogroup"
      aria-labelledby={promptIdOf(number)}
    >
      {values.map((value) => (
        <label key={value} className={styles["choice"]}>
          <input
            type="radio"
            name={`q${String(number)}`}
            value={value}
            checked={chosen === value}
            onChange={() => {
              onChoose(value);
            }}
          />
          <span className={styles["face"]}>{choiceWords(value)}</span>
        </label>
      ))}
    </div>
  );
}
