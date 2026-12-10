import { and, asc, eq, isNull, lt, or, sql } from "drizzle-orm";
import { z } from "zod";

import type { Database, Executor } from "@/lib/db";

import type { Ordinal } from "./agreement";
import type { CriterionBand } from "./bands";
import type { CountedFacts } from "./facts";
import type { CriterionComment, OverallJudgement } from "./provider/checklist";
import { markingRuns, markings } from "./tables";

/**
 * A Marking's record as the job works on it (tickets 31 and 32): taken for one try at a time, each
 * marking recorded as it is made, then marked with its bands, failed after every try, or let go
 * to be tried again. Each step is safe to run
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
  /** The Attempt's Writing band was out of line, so this answer needs a third marking. */
  readonly outOfLine: boolean;
};

const claimedRow = z.strictObject({
  id: z.string(),
  attemptId: z.string(),
  studentId: z.string(),
  place: z.number(),
  task: z.union([z.literal(1), z.literal(2)]),
  depth: z.enum(["bands", "detailed"]),
  tries: z.number(),
  outOfLine: z.boolean(),
});

const CLAIMED_COLUMNS = {
  id: markings.id,
  attemptId: markings.attemptId,
  studentId: markings.studentId,
  place: markings.place,
  task: markings.task,
  depth: markings.depth,
  tries: markings.tries,
  outOfLine: sql<boolean>`${markings.outOfLine} is not null`,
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

/**
 * Lets the Marking go after a failed try, to be tried again; the problem's kind is kept. A try
 * given back (the provider was busy) is not counted.
 */
export async function releaseMarking(
  db: Executor,
  id: string,
  problem: string,
  options: { readonly giveBackTry?: boolean } = {},
): Promise<void> {
  const tries = options.giveBackTry === true ? sql`${markings.tries} - 1` : markings.tries;
  await db
    .update(markings)
    .set({ claimedUntil: null, lastProblem: problem, tries })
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
  /** Its first two markings were more than half a band apart on a Criterion. */
  readonly disagreed: boolean;
};

export type Run = {
  readonly ordinal: Ordinal;
  readonly provider: string;
  readonly model: string;
  readonly checklistVersion: number;
  /** The whole-answer judgement made first, under each Criterion in order. */
  readonly overall: readonly OverallJudgement[];
  readonly answers: Readonly<Record<string, boolean>>;
  readonly bands: readonly CriterionBand[];
  readonly startedAt: Date;
  readonly milliseconds: number;
  /** At the detailed depth, the first marking's comments: kept on the Marking. */
  readonly comments: readonly CriterionComment[] | null;
};

/**
 * Records one marking as soon as it is made (story 248), so a try that fails later goes on from
 * the next marking. Safe to run twice: a marking already recorded is kept as it was.
 */
export async function recordRun(db: Database, marking: Claimed, run: Run): Promise<void> {
  const bands = run.bands.map((item) => ({ criterion: item.criterion, band: item.band }));
  const { comments, ...kept } = run;
  await db.transaction(async (tx) => {
    await tx
      .insert(markingRuns)
      .values({ ...kept, markingId: marking.id, bands, try: marking.tries })
      .onConflictDoNothing();
    if (comments !== null)
      await tx.update(markings).set({ comments }).where(eq(markings.id, marking.id));
  });
}

const runAnswers = z.record(z.string(), z.boolean());
const runOverall = z
  .array(z.strictObject({ criterion: z.string(), band: z.number(), reason: z.string() }))
  .nullable();

/** A marking made so far: its order, checklist answers and whole-answer bands (null before v2). */
export type RunSoFar = {
  readonly ordinal: number;
  readonly answers: Record<string, boolean>;
  readonly overall: readonly number[] | null;
};

/** The markings made so far, by order, with their checklist answers and whole-answer bands. */
export async function runsSoFar(db: Executor, markingId: string): Promise<readonly RunSoFar[]> {
  const rows = await db
    .select({
      ordinal: markingRuns.ordinal,
      answers: markingRuns.answers,
      overall: markingRuns.overall,
    })
    .from(markingRuns)
    .where(eq(markingRuns.markingId, markingId))
    .orderBy(asc(markingRuns.ordinal));
  return rows.map((row) => ({
    ordinal: row.ordinal,
    answers: runAnswers.parse(row.answers),
    overall: runOverall.parse(row.overall)?.map((part) => part.band) ?? null,
  }));
}

/** Records the bands given; the Marking is Marked and waits for the Attempt's other tasks. */
export async function markMarking(db: Executor, id: string, given: Given): Promise<void> {
  const { facts, bands, taskBand, floor, disagreed } = given;
  await db
    .update(markings)
    .set({
      ...{ state: "marked", facts, bands, taskBand, floor, disagreed },
      ...{ claimedUntil: null, lastProblem: null },
    })
    .where(and(eq(markings.id, id), eq(markings.state, "waiting")));
}

/** Whether every Marking of the Attempt is done (the Result is then ready). */
export async function allDone(db: Executor, attemptId: string): Promise<boolean> {
  const rows = await db
    .select({ state: markings.state })
    .from(markings)
    .where(eq(markings.attemptId, attemptId));
  return rows.length > 0 && rows.every((row) => row.state === "done");
}
