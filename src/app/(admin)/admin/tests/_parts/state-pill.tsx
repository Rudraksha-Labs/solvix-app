import { CircleCheck, EyeOff, PencilLine } from "lucide-react";
import type { ReactNode } from "react";

import type { TestState } from "@/modules/question-bank";

import styles from "./bank.module.css";
import { STATE_WORDS } from "./words";

const ICONS = { draft: PencilLine, published: CircleCheck, hidden: EyeOff } as const;

/** A Test's state (13.2, DS-4): its word and its icon on the soft ground of its kind. */
export function StatePill({ state }: Readonly<{ state: TestState }>): ReactNode {
  const Icon = ICONS[state];
  return (
    <span className={styles["state"]} data-kind={state}>
      <Icon aria-hidden="true" strokeWidth={2.4} />
      {STATE_WORDS[state]}
    </span>
  );
}
