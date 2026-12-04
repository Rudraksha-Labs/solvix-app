"use client";

import { useLayoutEffect, useState, type ReactNode } from "react";

import { motionAllowed } from "@/lib/motion";

import { COUNT_MS, countValue } from "./reveal";

type Count = {
  readonly value: number;
  readonly step: number;
  readonly delay: number;
  readonly show: (value: number) => void;
};

/** Run the count from 0 to the value after the delay; answers how to stop it. */
function runCount(count: Count): () => void {
  let frame = 0;
  const start = performance.now() + count.delay;
  count.show(0);
  const tick = (now: number) => {
    const progress = (now - start) / COUNT_MS;
    count.show(countValue(progress, count.value, count.step));
    if (progress < 1) frame = requestAnimationFrame(tick);
  };
  frame = requestAnimationFrame(tick);
  return () => {
    cancelAnimationFrame(frame);
  };
}

/**
 * A number that counts up when a Result arrives (design system 11.1, Reveal). The final number
 * is in the page from the start; with less motion it simply stays there (11.7). The digits are
 * hidden from a screen reader: the element around them carries the value in words.
 */
export function CountUp({
  value,
  step = 1,
  decimals = 0,
  delay = 0,
}: Readonly<{ value: number; step?: number; decimals?: number; delay?: number }>): ReactNode {
  const [shown, show] = useState(value);
  useLayoutEffect(() => {
    if (!motionAllowed()) return undefined;
    return runCount({ value, step, delay, show });
  }, [value, step, delay]);
  return <span aria-hidden="true">{shown.toFixed(decimals)}</span>;
}
