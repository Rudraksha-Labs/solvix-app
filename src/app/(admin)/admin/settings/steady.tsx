import type { ReactNode } from "react";

import { Group } from "./parts";
import styles from "./settings.module.css";

/**
 * How Marking is kept steady (ticket 30; story 244; ADR 0006): randomness off, the pinned model,
 * the checklist version and every answer marked twice. Fixed by Solvix, not by Settings.
 */
export function Steady({
  model,
  checklistVersion,
  temperature = 0,
}: Readonly<{ model: string | null; checklistVersion: number; temperature?: number }>): ReactNode {
  return (
    <Group title="How Marking is kept steady">
      <dl className={styles["facts"]}>
        <div>
          <dt>Randomness</dt>
          <dd>
            {temperature === 0 ? "Off" : `Temperature ${String(temperature)}, set by the server`}
          </dd>
        </div>
        <div>
          <dt>Model</dt>
          <dd className={styles["num"]}>{model === null ? "Not set yet" : `Pinned to ${model}`}</dd>
        </div>
        <div>
          <dt>Checklist version</dt>
          <dd className={styles["num"]}>{checklistVersion}</dd>
        </div>
        <div>
          <dt>Every answer is marked twice</dt>
          <dd>
            When the two markings differ by more than half a band on any Criterion, or the Writing
            band is 1.5 or more away from the Student&apos;s Reading and Listening, it is marked a
            third time and flagged on the AI Marking page for an Admin to read.
          </dd>
        </div>
      </dl>
      <p className={styles["hint"]}>
        Fixed by Solvix, not by Settings. Code counts what can be counted; the AI answers a fixed
        checklist for each Criterion; code turns the answers into bands.
      </p>
    </Group>
  );
}
