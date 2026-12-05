import { nepalDate } from "@/lib/time";

import type { ProgressItem } from "./figures";

/**
 * Tests done each week (ticket 36; story 144): Express Mocks and Module Mocks counted by the week
 * they were submitted in, a week starting on Monday in Nepal time. Pure.
 */

export type WeekCount = {
  /** The Monday the week starts on, as "2026-11-30". */
  readonly start: string;
  readonly express: number;
  readonly module: number;
};

const DAY_MS = 24 * 60 * 60 * 1000;
const WEEK = 7;
/** 1 January 1970 was a Thursday: three days after a Monday. */
const THURSDAY = 3;

/** The day's number since 1 January 1970, in Nepal time. */
function dayNumber(at: Date): number {
  return Math.round(Date.parse(`${nepalDate(at)}T00:00:00Z`) / DAY_MS);
}

/** The Monday on or before a day, as its number. */
function mondayOf(at: Date): number {
  const day = dayNumber(at);
  return day - ((day + THURSDAY) % WEEK);
}

function isoOf(day: number): string {
  return new Date(day * DAY_MS).toISOString().slice(0, 10);
}

/**
 * Every week from the period's start (or the oldest item's week, for all time) to this week,
 * oldest first, each with its counts. No item and no period start gives no weeks.
 */
export function weekCounts(
  items: readonly ProgressItem[],
  from: Date | null,
  at: Date,
): readonly WeekCount[] {
  const oldest = from ?? items.at(-1)?.submittedAt ?? null;
  if (oldest === null) return [];
  const first = mondayOf(oldest);
  const weeks = Array.from({ length: (mondayOf(at) - first) / WEEK + 1 }, (_, index) => ({
    start: isoOf(first + index * WEEK),
    express: 0,
    module: 0,
  }));
  for (const item of items) {
    const week = weeks[(mondayOf(item.submittedAt) - first) / WEEK];
    if (week !== undefined) week[item.kind] += 1;
  }
  return weeks;
}
