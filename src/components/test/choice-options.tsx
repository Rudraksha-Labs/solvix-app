import type { ReactNode } from "react";

import styles from "./choice-options.module.css";
import { promptIdOf } from "./question";

/**
 * Multiple Choice with one answer (story 90; design system 10.10 `.choice`): one option chosen
 * from a radio group, named by its question's prompt. A chosen option is Solvix violet in every
 * Module, never the Module's own colour, and nothing is green or red (DS-10). The option's text
 * is shown as typed (DS-23).
 */

export type ChoiceOption = { readonly id: string; readonly text: string };

type ChoiceOptionsProps = {
  readonly number: number;
  readonly options: readonly ChoiceOption[];
  readonly chosen: string | undefined;
  readonly onChoose: (id: string) => void;
};

export function ChoiceOptions({
  number,
  options,
  chosen,
  onChoose,
}: ChoiceOptionsProps): ReactNode {
  return (
    <div className={styles["options"]} role="radiogroup" aria-labelledby={promptIdOf(number)}>
      {options.map((option) => (
        <label key={option.id} className={styles["choice"]}>
          <input
            type="radio"
            name={`q${String(number)}`}
            value={option.id}
            checked={chosen === option.id}
            onChange={() => {
              onChoose(option.id);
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
