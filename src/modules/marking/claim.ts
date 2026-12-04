import { and, eq, isNull, lt, or, sql } from "drizzle-orm";
import { z } from "zod";

import type { Database, Executor } from "@/lib/db";

import type { CriterionBand } from "./bands";
import type { CountedFacts } from "./facts";
import type { CriterionComment } from "./provider/checklist";
import { markingRuns, markings } from "./tables";

/**
 * A Marking's record as the job works on it (ticket 31): taken for one try at a time, then done
 * with its bands, failed after every try, or let go to be tried again. Each step is safe to run
 * twice: a Marking already done or failed is never taken again.
 */

/** A try holds the Marking this long; a run that died lets it go when this passes. */
const HOLD_MS = 5 * 60 * 1000;

export type Claimed = {
  readonly id: string;
  readonly attemptId: string;
  readonly studentId: string;
  readonly place: number;
  readonly task: 1 | 2;
  readonly depth: "bands" | "detailed";
  /** This try's number, from 1. */
  readonly tries: number;
};

const claimedRow = z.strictObject({
  id: z.string(),
  attemptId: z.string(),
  studentId: z.string(),
  place: z.number(),
  task: z.union([z.literal(1), z.literal(2)]),
  depth: z.enum(["bands", "detailed"]),
  tries: z.number(),
});

const CLAIMED_COLUMNS = {
  id: markings.id,
  attemptId: markings.attemptId,
  studentId: markings.studentId,
  place: markings.place,
  task: markings.task,
  depth: markings.depth,
  tries: markings.tries,
};

/** Takes a waiting Marking for one try; null when it is done, failed or held by another run. */
export async function claimMarking(db: Executor, id: string, now: Date): Promise<Claimed | null> {
  const free = or(isNull(markings.claimedUntil), lt(markings.claimedUntil, now));
  const rows = await db
    .update(markings)
    .set({ tries: sql`${markings.tries} + 1`, claimedUntil: new Date(now.getTime() + HOLD_MS) })
    .where(and(eq(markings.id, id), eq(markings.state, "waiting"), free))
    .returning(CLAIMED_COLUMNS);
  const [row] = rows;
  return row === undefined ? null : claimedRow.parse(row);
}

/** Lets the Marking go after a failed try, to be tried again; the problem's kind is kept. */
export async function releaseMarking(db: Executor, id: string, problem: string): Promise<void> {
  await db
    .update(markings)
    .set({ claimedUntil: null, lastProblem: problem })
    .where(and(eq(markings.id, id), eq(markings.state, "waiting")));
}

/** Records the Marking as Failed after its last try (it waits for an Admin's "Run again"). */
export async function failMarking(
  db: Executor,
  id: string,
  problem: string,
  at: Date,
): Promise<void> {
  await db
    .update(markings)
    .set({ state: "failed", claimedUntil: null, lastProblem: problem, finishedAt: at })
    .where(and(eq(markings.id, id), eq(markings.state, "waiting")));
}

export type Given = {
  readonly facts: CountedFacts;
  readonly bands: readonly CriterionBand[];
  readonly taskBand: number;
  readonly floor: "nothing" | "few-words" | null;
  readonly comments: readonly CriterionComment[] | null;
};

export type Run = {
  readonly provider: string;
  readonly model: string;
  readonly checklistVersion: number;
  readonly answers: Readonly<Record<string, boolean>>;
  readonly startedAt: Date;
  readonly milliseconds: number;
};

/** Records the band given and, when the AI Provider was asked, its marking; the Marking is done. */
async function recordRun(tx: Executor, marking: Claimed, given: Given, run: Run): Promise<void> {
  const bands = given.bands.map((item) => ({ criterion: item.criterion, band: item.band }));
  await tx
    .insert(markingRuns)
    .values({ ...run, markingId: marking.id, ordinal: 1, bands, try: marking.tries })
    .onConflictDoNothing();
}

export async function finishMarking(
  db: Database,
  marking: Claimed,
  given: Given & { readonly run: Run | null; readonly at: Date },
): Promise<void> {
  await db.transaction(async (tx) => {
    if (given.run !== null) await recordRun(tx, marking, given, given.run);
    const { facts, bands, taskBand, floor, comments } = given;
    await tx
      .update(markings)
      .set({
        ...{ state: "done", facts, bands, taskBand, floor, comments, finishedAt: given.at },
        ...{ claimedUntil: null, lastProblem: null },
      })
      .where(and(eq(markings.id, marking.id), eq(markings.state, "waiting")));
  });
}

/** Whether every Marking of the Attempt is done (the Result is then ready). */
export async function allDone(db: Executor, attemptId: string): Promise<boolean> {
  const rows = await db
    .select({ state: markings.state })
    .from(markings)
    .where(eq(markings.attemptId, attemptId));
  return rows.length > 0 && rows.every((row) => row.state === "done");
}
