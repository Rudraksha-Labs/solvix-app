import { CircleCheck, CircleDashed, CircleX } from "lucide-react";
import type { ReactNode } from "react";

import type { RecordingState } from "@/modules/question-bank";

import styles from "./bank.module.css";
import { RECORDING_WORDS } from "./recording-words";

const ICONS = {
  plays: CircleCheck,
  broken: CircleX,
  unchecked: CircleDashed,
  missing: CircleDashed,
} as const;

const KINDS = { plays: "published", broken: "bad", unchecked: "off", missing: "off" } as const;

/**
 * Whether a Listening Test's recordings play (story 209; prototype: the Question Bank's Recording
 * column): its word and icon on the soft ground of its kind (DS-4), or "No recording" for a Test
 * of another Module.
 */
export function RecordingPill({
  state,
  words,
}: Readonly<{ state: RecordingState | null; words?: string }>): ReactNode {
  if (state === null) return <span className={styles["muted"]}>No recording</span>;
  const Icon = ICONS[state];
  return (
    <span className={styles["state"]} data-kind={KINDS[state]}>
      <Icon aria-hidden="true" strokeWidth={2.4} />
      {words ?? RECORDING_WORDS[state]}
    </span>
  );
}
