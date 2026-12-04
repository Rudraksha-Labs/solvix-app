import { and, count, eq, gte, isNotNull, isNull, or, sql } from "drizzle-orm";

import type { Executor } from "@/lib/db";
import { nepalMonthStart } from "@/lib/time";

import { markings } from "./tables";

/**
 * This month's figures on the AI Marking page (story 247): the Markings asked for since the first
 * of the month (Nepal time), those failed and flagged waiting for an Admin now, and the average
 * time from submitting to the band given of those marked by the AI Provider this month.
 */
export type MarkingMonth = {
  readonly markings: number;
  readonly failed: number;
  readonly flagged: number;
  /** Whole seconds; null when none was marked this month. */
  readonly averageSeconds: number | null;
};

async function counted(db: Executor, where: ReturnType<typeof and>): Promise<number> {
  const [row] = await db.select({ n: count() }).from(markings).where(where);
  return row?.n ?? 0;
}

export async function markingMonth(db: Executor, at: Date): Promise<MarkingMonth> {
  const start = nepalMonthStart(at);
  const flagged = or(eq(markings.disagreed, true), isNotNull(markings.outOfLine));
  const [average] = await db
    .select({
      seconds: sql<
        number | null
      >`round(avg(extract(epoch from ${markings.finishedAt} - ${markings.createdAt})))::int`,
    })
    .from(markings)
    .where(
      and(eq(markings.state, "done"), isNull(markings.floor), gte(markings.finishedAt, start)),
    );
  return {
    markings: await counted(db, gte(markings.createdAt, start)),
    failed: await counted(db, eq(markings.state, "failed")),
    flagged: await counted(
      db,
      and(eq(markings.state, "done"), flagged, isNull(markings.readState)),
    ),
    averageSeconds: average?.seconds ?? null,
  };
}
