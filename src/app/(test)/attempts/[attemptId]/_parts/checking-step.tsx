"use client";

import type { ReactNode } from "react";

import { clockWords } from "@/components/test/clock";
import { useTimeLeft } from "@/components/test/timer";
import { checkLeft } from "@/lib/forms/recording-place";

import styles from "./listening.module.css";
import { isLastCheck, type Flow } from "./recording/flow";
import type { Clock } from "./use-attempt";
import { checkingWords, LISTENING, nextPartWords, partEndedWords } from "./words";

function noop(): void {
  return;
}

/** The last checking time: the test then submits itself (story 104; decision 215). */
function LastCheck({ clock }: Readonly<{ clock: Clock }>): ReactNode {
  const left = useTimeLeft({ deadline: clock.deadline, serverNow: clock.now, onZero: noop });
  return (
    <>
      <h2>{LISTENING.endedTitle}</h2>
      <p role="status">{LISTENING.lastCheck}</p>
      <p className={styles["count"]}>{checkingWords(clockWords(left))}</p>
    </>
  );
}

/**
 * A part's 30 seconds of checking time (decision 215): a message in the player, not a dialog, so
 * the answers stay in reach. The next part starts by itself; nothing here skips the wait.
 */
type CheckingProps = {
  readonly flow: Flow;
  readonly clock: Clock;
  /** The volume, kept in reach for the next part. */
  readonly children: ReactNode;
};

export function Checking({ flow, clock, children }: Readonly<CheckingProps>): ReactNode {
  if (isLastCheck(flow)) return <LastCheck clock={clock} />;
  return (
    <>
      <h2>{partEndedWords(flow.part)}</h2>
      <p role="status">{LISTENING.checkNow}</p>
      <p className={styles["count"]}>
        {nextPartWords(flow.part + 1, checkLeft(flow.lengths, flow))}
      </p>
      {children}
    </>
  );
}
