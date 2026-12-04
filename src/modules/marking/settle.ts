import { and, count, eq, inArray, sql } from "drizzle-orm";

import type { Database, Executor } from "@/lib/db";

import { outOfLine, type OtherBands } from "./agreement";
import { writingBand } from "./bands";
import { markingRuns, markings } from "./tables";

/**
 * Settling an Attempt's Marking (ticket 32; spec, Writing Marking; decisions 101 and 115): once
 * every task is Marked, the Writing band is compared with the Student's latest Reading and
 * Listening bands. Out of line by 1.5 bands or more, each task marked by the AI Provider is
 * flagged and, unless it has one already, sent back for a third marking; then the Attempt is
 * Done and the Result shows at once. A flag never holds it back further. Run under a lock on the
 * Attempt, so two tasks finishing together settle it once.
 */

/** The bands compared when the Writing band was out of line, kept with each flagged Marking. */
export type OutOfLine = OtherBands & { readonly writing: number };

export type Settled =
  | { readonly kind: "waiting" | "done" }
  | { readonly kind: "again"; readonly markingIds: readonly string[] };

type Row = {
  readonly id: string;
  readonly state: string;
  readonly task: number;
  readonly taskBand: number | null;
  readonly floor: string | null;
  readonly outOfLine: unknown;
};

function bandOf(rows: readonly Row[]): number {
  const one = rows.find((row) => row.task === 1)?.taskBand ?? null;
  const two = rows.find((row) => row.task === 2)?.taskBand ?? null;
  if (one !== null && two !== null) return writingBand(one, two);
  return one ?? two ?? 0;
}

async function finish(tx: Executor, attemptId: string, at: Date): Promise<Settled> {
  await tx
    .update(markings)
    .set({ state: "done", finishedAt: at })
    .where(and(eq(markings.attemptId, attemptId), eq(markings.state, "marked")));
  return { kind: "done" };
}

/** The Markings that have fewer than three markings, of those given. */
async function withoutThird(tx: Executor, ids: readonly string[]): Promise<readonly string[]> {
  const rows = await tx
    .select({ id: markingRuns.markingId, made: count() })
    .from(markingRuns)
    .where(inArray(markingRuns.markingId, [...ids]))
    .groupBy(markingRuns.markingId);
  return ids.filter((id) => (rows.find((row) => row.id === id)?.made ?? 0) < 3);
}

/** Flags the tasks marked by the AI Provider as out of line; those without a third go back. */
async function flagOutOfLine(
  tx: Executor,
  marked: readonly Row[],
  compared: OutOfLine,
): Promise<readonly string[]> {
  const ids = marked.map((row) => row.id);
  await tx.update(markings).set({ outOfLine: compared }).where(inArray(markings.id, ids));
  const again = await withoutThird(tx, ids);
  if (again.length === 0) return again;
  await tx
    .update(markings)
    .set({ state: "waiting", bands: null, taskBand: null, tries: 0, claimedUntil: null })
    .where(inArray(markings.id, [...again]));
  return again;
}

type SettleInput = {
  readonly attemptId: string;
  readonly studentId: string;
  readonly at: Date;
  readonly otherBands: (studentId: string) => Promise<OtherBands>;
};

async function settleLocked(tx: Executor, input: SettleInput): Promise<Settled> {
  const rows: readonly Row[] = await tx
    .select()
    .from(markings)
    .where(eq(markings.attemptId, input.attemptId));
  if (rows.length === 0 || rows.some((row) => row.state !== "marked")) return { kind: "waiting" };
  const marked = rows.filter((row) => row.floor === null);
  if (marked.length === 0 || rows.some((row) => row.outOfLine !== null))
    return finish(tx, input.attemptId, input.at);
  const writing = bandOf(rows);
  const others = await input.otherBands(input.studentId);
  if (!outOfLine(writing, others)) return finish(tx, input.attemptId, input.at);
  const again = await flagOutOfLine(tx, marked, { writing, ...others });
  return again.length === 0
    ? finish(tx, input.attemptId, input.at)
    : { kind: "again", markingIds: again };
}

export async function settleAttempt(db: Database, input: SettleInput): Promise<Settled> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${input.attemptId}))`);
    return settleLocked(tx, input);
  });
}
