import { ChevronLeft, ChevronRight } from "lucide-react";
import type { ReactNode } from "react";

import styles from "./question-strip.module.css";

/**
 * The numbered question strip (story 84; design system 10.10 `.strip`): one square for each
 * question, scrolling sideways with no scrollbar, with Previous and Next beside it. An answered
 * square is Solvix violet with a bar under its number (a shape, not only colour; DS-4, DS-10); a
 * flagged one has a sun corner fold; the current one an ink outline. Each square's label says
 * its state. Pressing a square goes to its question. Nothing moves (11.4).
 */

type StripProps = {
  readonly numbers: readonly number[];
  readonly answered: ReadonlySet<number>;
  readonly flagged: ReadonlySet<number>;
  readonly current: number | null;
  readonly onGo: (number: number) => void;
};

export function squareLabel(number: number, answered: boolean, flagged: boolean): string {
  const state = answered ? "answered" : "not answered";
  return `Question ${String(number)}, ${state}${flagged ? ", flagged" : ""}`;
}

/** The question before or after the current one, or null at either end. */
export function stepFrom(
  numbers: readonly number[],
  current: number | null,
  step: -1 | 1,
): number | null {
  const at = current === null ? -1 : numbers.indexOf(current);
  if (at === -1) return step === 1 ? (numbers[0] ?? null) : null;
  return numbers[at + step] ?? null;
}

function Step({ step, ...props }: Readonly<StripProps & { step: -1 | 1 }>): ReactNode {
  const to = stepFrom(props.numbers, props.current, step);
  const Icon = step === 1 ? ChevronRight : ChevronLeft;
  return (
    <button
      type="button"
      className={styles["step"]}
      aria-label={step === 1 ? "Next question" : "Previous question"}
      disabled={to === null}
      onClick={() => {
        if (to !== null) props.onGo(to);
      }}
    >
      <Icon aria-hidden="true" strokeWidth={2.4} />
    </button>
  );
}

export function QuestionStrip(props: StripProps): ReactNode {
  const { numbers, answered, flagged, current, onGo } = props;
  return (
    <div className={styles["row"]}>
      <Step step={-1} {...props} />
      <nav className={styles["strip"]} aria-label="Questions">
        {numbers.map((number) => (
          <button
            key={number}
            type="button"
            className={styles["square"]}
            data-answered={answered.has(number) ? "" : undefined}
            data-flagged={flagged.has(number) ? "" : undefined}
            data-square={number}
            aria-current={current === number ? "true" : undefined}
            aria-label={squareLabel(number, answered.has(number), flagged.has(number))}
            onClick={() => {
              onGo(number);
            }}
          >
            {number}
          </button>
        ))}
      </nav>
      <Step step={1} {...props} />
    </div>
  );
}
