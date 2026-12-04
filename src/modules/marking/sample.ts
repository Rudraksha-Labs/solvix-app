import { desc, eq, sql } from "drizzle-orm";
import { z } from "zod";

import type { Database, Executor } from "@/lib/db";
import { defineJob, defineQueueable, type JobDefinition } from "@/lib/entry";
import { NEPAL_TIME_ZONE, nepalDate } from "@/lib/time";

import { attemptsToRead, type MarkingToRead } from "./review";
import { markingSamples, markings } from "./tables";

/**
 * The random sample of recent Markings (story 251; decision 101): each morning a job draws a few
 * Attempts marked by the AI Provider in the last week, afresh, for an Admin to open and read as
 * they were marked, with what the Student's Tier showed them. Drawn once a day: run twice, the
 * day keeps its sample.
 */

/** Attempts drawn each day. */
export const SAMPLE_SIZE = 5;
/** Drawn from the Attempts whose Marking finished in this many days before the draw. */
export const SAMPLE_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;

export const MARKING_SAMPLE_CRON = "15 6 * * *";
export const MARKING_SAMPLE_TIME_ZONE = NEPAL_TIME_ZONE;

/** Draws today's sample, unless it is drawn already; answers how many Attempts it holds. */
export async function drawSample(db: Database, at: Date): Promise<number> {
  const day = nepalDate(at);
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`marking-sample:${day}`}))`);
    const drawn = await tx.select().from(markingSamples).where(eq(markingSamples.day, day));
    if (drawn.length > 0) return drawn.length;
    const since = new Date(at.getTime() - SAMPLE_DAYS * DAY_MS);
    const picked = await tx.execute<{ attempt_id: string }>(
      sql`SELECT attempt_id FROM ${markings}
          GROUP BY attempt_id
          HAVING bool_and(state = 'done') AND bool_or(floor IS NULL) AND max(finished_at) >= ${since.toISOString()}
          ORDER BY random() LIMIT ${SAMPLE_SIZE}`,
    );
    const rows = picked.rows.map((row) => ({ day, attemptId: row.attempt_id, drawnAt: at }));
    if (rows.length > 0) await tx.insert(markingSamples).values(rows);
    return rows.length;
  });
}

export type MarkingSample = {
  /** The day it was drawn, Nepal time ("2026-12-10"); null when none has been drawn yet. */
  readonly day: string | null;
  /** Each sampled Attempt's Markings, task by task. */
  readonly markings: readonly MarkingToRead[];
};

/** The latest sample drawn, to read. */
export async function markingSample(db: Executor): Promise<MarkingSample> {
  const [latest] = await db
    .select({ day: markingSamples.day })
    .from(markingSamples)
    .orderBy(desc(markingSamples.day))
    .limit(1);
  if (latest === undefined) return { day: null, markings: [] };
  const rows = await db.select().from(markingSamples).where(eq(markingSamples.day, latest.day));
  const read = await attemptsToRead(
    db,
    rows.map((row) => row.attemptId),
  );
  return { day: latest.day, markings: read };
}

const markingSampleSchema = z.strictObject({});
const MARKING_SAMPLE_SPEC = { name: "marking-sample", schema: markingSampleSchema };

/** The job as the sending side sees it. */
export const MARKING_SAMPLE = defineQueueable(MARKING_SAMPLE_SPEC);

export function markingSampleJob(deps: {
  readonly db: Database;
  readonly now: () => Date;
}): JobDefinition<typeof markingSampleSchema> {
  return defineJob({
    ...MARKING_SAMPLE_SPEC,
    handler: async (_data, context) => {
      const drawn = await drawSample(deps.db, deps.now());
      context.logger.info("marking sample drawn", { attempts: drawn });
    },
  });
}
