import { Check } from "lucide-react";
import type { ReactNode } from "react";

import styles from "./request.module.css";

/**
 * "Where it is" (design system 10.11, the progress track): sent, checked by an Admin, and the
 * Tier switched on, each step done, happening now or still to come, in words as well (DS-4).
 */
export type TrackStep = {
  readonly title: string;
  readonly line: string;
  readonly step: "done" | "doing" | "todo";
};

const STEP_WORDS = { done: "done", doing: "happening now", todo: "not yet" } as const;

export function Track({ steps }: Readonly<{ steps: readonly TrackStep[] }>): ReactNode {
  return (
    <section className={styles["card"]} aria-labelledby="where-it-is">
      <h2 id="where-it-is">Where it is</h2>
      <ol className={styles["track"]}>
        {steps.map((step, index) => (
          <li key={step.title} data-step={step.step}>
            <span className={`${styles["dot"] ?? ""} ${step.step === "doing" ? "bob" : ""}`}>
              {step.step === "done" ? (
                <Check aria-hidden="true" strokeWidth={3.2} />
              ) : (
                String(index + 1)
              )}
            </span>
            <span className={styles["step"]}>
              <b>
                {step.title}
                <span className="sr-only"> ({STEP_WORDS[step.step]})</span>
              </b>
              <span className={styles["muted"]}>{step.line}</span>
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}
