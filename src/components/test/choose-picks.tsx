import type { ReactNode } from "react";

import styles from "./choice-options.module.css";
import type { ChoiceOption } from "./choice-options";
import { promptIdOf, questionIdOf } from "./question";

/**
 * Multiple Choice with two or three answers (ticket 05; README 7.3): the Student picks exactly
 * `choose` options, shown as boxes, and the line under the prompt says how many are picked. The
 * question uses `choose` numbers: the picks are saved under them in the options' order, one
 * letter each, so the order of picking does not matter. Once enough are picked, the others wait
 * until one is taken off. Picked is Solvix violet, never green or red (DS-10).
 */

type ChoosePicksProps = {
  readonly numbers: readonly number[];
  readonly options: readonly ChoiceOption[];
  readonly answers: Readonly<Record<number, string>>;
  readonly onAnswer: (number: number, value: string) => void;
};

const WORDS = ["", "one", "two", "three"];

export function pickedWords(picked: number, choose: number): string {
  return `${String(picked)} of ${WORDS[choose] ?? String(choose)} picked`;
}

/** The picks after one option is pressed: added, or taken off. */
export function nextPicks(now: readonly string[], id: string, order: readonly string[]): string[] {
  const picks = now.includes(id) ? now.filter((item) => item !== id) : [...now, id];
  return order.filter((item) => picks.includes(item));
}

type FacesProps = {
  readonly first: number;
  readonly options: readonly ChoiceOption[];
  readonly picked: readonly string[];
  readonly full: boolean;
  readonly onPress: (id: string) => void;
};

function Faces({ first, options, picked, full, onPress }: FacesProps): ReactNode {
  return (
    <div
      className={`${styles["options"] ?? ""} ${styles["many"] ?? ""}`}
      role="group"
      aria-labelledby={promptIdOf(first)}
    >
      {options.map((option) => (
        <label key={option.id} className={styles["choice"]}>
          <input
            type="checkbox"
            value={option.id}
            checked={picked.includes(option.id)}
            disabled={full && !picked.includes(option.id)}
            onChange={() => {
              onPress(option.id);
            }}
          />
          <span className={styles["face"]}>
            <b>{option.id}</b> <span>{option.text}</span>
          </span>
        </label>
      ))}
    </div>
  );
}

export function ChoosePicks({ numbers, options, answers, onAnswer }: ChoosePicksProps): ReactNode {
  const order = options.map((option) => option.id);
  const picked = numbers.flatMap((number) => {
    const value = answers[number];
    return value !== undefined && order.includes(value) ? [value] : [];
  });
  const press = (id: string): void => {
    const picks = nextPicks(picked, id, order);
    numbers.forEach((number, index) => {
      onAnswer(number, picks[index] ?? "");
    });
  };
  return (
    <>
      {numbers.slice(1).map((number) => (
        <span key={number} id={questionIdOf(number)} data-question={number} />
      ))}
      <p className={styles["picked"]} aria-live="polite">
        {pickedWords(picked.length, numbers.length)}
      </p>
      <Faces
        first={numbers[0] ?? 0}
        options={options}
        picked={picked}
        full={picked.length >= numbers.length}
        onPress={press}
      />
    </>
  );
}
