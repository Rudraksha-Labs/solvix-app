import { whenWords } from "@/lib/time/nepal";
import type { ResultHistory, Trend } from "@/modules/results";

import { shownWords } from "../../tests/_words/test-words";

/**
 * The words of a retake on a Result (ticket 35; story 140; decision 123; prototype: a Result of a
 * retake): the comparison with the time before, and the offer to take the Test again. Pure.
 */
export const RETAKE = {
  again: "Take this Test again",
  kept: "Your earlier Results are kept, so you can see your score go up.",
  pending: "The comparison with last time comes when this Marking is ready.",
  region: "Compared with last time",
} as const;

const LEADS: Readonly<Record<Trend, string>> = {
  better: "You improved",
  same: "The same as last time",
  lower: "Lower than last time",
};

export type ComparisonWords = {
  readonly trend: Trend | null;
  readonly lead: string | null;
  readonly text: string;
};

/** "You have taken this Test 2 times." */
const timesWords = (times: number): string => `You have taken this Test ${String(times)} times.`;

/** The comparison in words; null on a first attempt, which has nothing before it. */
export function comparisonWords(history: ResultHistory, now: Date): ComparisonWords | null {
  const { comparison, times } = history;
  if (comparison === null) return null;
  if (comparison.state === "times-only")
    return { trend: null, lead: null, text: timesWords(times) };
  if (comparison.state === "pending")
    return { trend: null, lead: null, text: `${RETAKE.pending} ${timesWords(times)}` };
  const before = `${shownWords(comparison.before)} last time (${whenWords(comparison.beforeAt, now)})`;
  return {
    trend: comparison.trend,
    lead: LEADS[comparison.trend],
    text: `${before}, ${shownWords(comparison.now)} now. ${timesWords(times)}`,
  };
}
