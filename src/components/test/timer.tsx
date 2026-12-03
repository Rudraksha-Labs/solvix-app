"use client";

import { Clock } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";

import { clockWords, URGENCY_WORDS, urgencyOf } from "./clock";
import styles from "./timer.module.css";

/**
 * The timer of a running test (stories 72, 73 and 77; design system 10.9; ADR 0004). It counts
 * down from the server's deadline and the server's time, sent with the page and each save; the
 * time between is measured by the browser's steady clock, so a wrong or changed device clock
 * changes nothing. At zero it says so once.
 */

const TICK_MS = 250;

type TimerProps = {
  /** The deadline, by the server's clock (milliseconds). */
  readonly deadline: number;
  /** The server's time when it was last heard from (milliseconds). */
  readonly serverNow: number;
  /** The Test's length, for the five-minute warning. */
  readonly minutes: number;
  readonly onZero: () => void;
};

/** Time left, ticking; told once when it reaches zero. */
function useTimeLeft({ deadline, serverNow, onZero }: Omit<TimerProps, "minutes">): number {
  const [left, setLeft] = useState(deadline - serverNow);
  const zero = useRef(onZero);
  useEffect(() => {
    zero.current = onZero;
  }, [onZero]);
  useEffect(() => {
    const heard = performance.now();
    let told = false;
    const tick = (): void => {
      const ms = Math.max(0, deadline - (serverNow + performance.now() - heard));
      setLeft(ms);
      if (ms > 0 || told) return;
      told = true;
      zero.current();
    };
    const timer = window.setInterval(tick, TICK_MS);
    return () => {
      window.clearInterval(timer);
    };
  }, [deadline, serverNow]);
  return left;
}

export function Timer(props: TimerProps): ReactNode {
  const left = useTimeLeft(props);
  const urgency = urgencyOf(left, props.minutes);
  return (
    <div
      className={styles["timer"]}
      role="timer"
      aria-label="Time left"
      data-u={urgency ?? undefined}
    >
      <Clock aria-hidden="true" strokeWidth={2.4} />
      <span className={styles["time"]}>{clockWords(left)}</span>
      {urgency === null ? null : <em>{URGENCY_WORDS[urgency]}</em>}
    </div>
  );
}
