import type { ReactNode } from "react";

import styles from "./choice-options.module.css";

/**
 * Multiple Choice with one answer (story 90; design system 10.10 `.choice`): one option chosen
 * from a radio group. A chosen option is Solvix violet in every Module, never the Module's own
 * colour, and nothing is green or red (DS-10). The option's text is shown as typed (DS-23).
 */

export type ChoiceOption = { readonly id: string; readonly text: string };

type ChoiceOptionsProps = {
  /** The question's number, naming the group. */
  readonly number: number;
  readonly prompt: string;
  readonly options: readonly ChoiceOption[];
  readonly chosen: string | undefined;
  readonly onChoose: (id: string) => void;
};

export function ChoiceOptions({
  number,
  prompt,
  options,
  chosen,
  onChoose,
}: ChoiceOptionsProps): ReactNode {
  const promptId = `q-${String(number)}-prompt`;
  return (
    <div className={styles["question"]} id={`q-${String(number)}`}>
      <span className={styles["number"]} aria-hidden="true">
        {number}
      </span>
      <p className={styles["prompt"]} id={promptId}>
        <span className="sr-only">Question {number}: </span>
        {prompt}
      </p>
      <div className={styles["options"]} role="radiogroup" aria-labelledby={promptId}>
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
    </div>
  );
}
