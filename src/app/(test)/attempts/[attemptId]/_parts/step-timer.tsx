import { Clock } from "lucide-react";
import type { ReactNode } from "react";

import { clockWords } from "@/components/test/clock";
import styles from "@/components/test/timer.module.css";

import type { StepTime } from "./recording/flow";
import { LISTENING, partName, partTimerName } from "./words";

/**
 * A Listening test's timer (decision 247): in the test bar where every test has its timer, it
 * shows only the step the Student is on, the part with its time left ("Part 2 · 4:12"), then the
 * checking time ("Check · 0:30"), never the whole test's. It follows the recording's own place,
 * so it stands still while the part waits for a press. The test still ends by the server's
 * deadline (ADR 0004).
 */

type StepTimerProps = { readonly time: StepTime };

export function StepTimer({ time }: StepTimerProps): ReactNode {
  const checking = time.kind === "check";
  return (
    <div
      className={styles["timer"]}
      role="timer"
      aria-label={checking ? LISTENING.checkTimerName : partTimerName(time.part)}
    >
      <Clock aria-hidden="true" strokeWidth={2.4} />
      <em>{checking ? LISTENING.checkTimer : partName(time.part)}</em>{" "}
      <span className={styles["time"]}>{clockWords(time.seconds * 1000)}</span>
    </div>
  );
}
