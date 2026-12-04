import { and, eq, isNull, lt, sql } from "drizzle-orm";

import type { Database, Executor } from "@/lib/db";

import { GRACE_MS, ownAttempt, type AttemptRow } from "./rows";
import { attempts } from "./tables";

/**
 * Submitting (stories 77 to 79): by the Student, or by the clock at zero, whether from the page
 * or the sweep (ADR 0004, 0008). The server decides which: a submit at or after the deadline is
 * the clock's, dated at the deadline. Submitting twice changes nothing.
 */

export type SubmitResult =
  | { readonly ok: true; readonly attemptId: string }
  | { readonly ok: false; readonly reason: "not_found" };

/** Submit this Attempt now if it is still in progress; nothing when it was submitted already. */
export async function closeAttempt(db: Executor, row: AttemptRow, at: Date): Promise<void> {
  const byClock = at.getTime() >= row.deadline.getTime();
  await db
    .update(attempts)
    .set({ submittedAt: byClock ? row.deadline : at, submittedBy: byClock ? "clock" : "student" })
    .where(and(eq(attempts.id, row.id), isNull(attempts.submittedAt)));
}

export type SubmitInput = {
  readonly studentId: string;
  readonly attemptId: string;
  readonly at: Date;
};

/** The Student's Submit (story 79), or their page at zero (story 77). */
export async function submitAttempt(db: Database, input: SubmitInput): Promise<SubmitResult> {
  return db.transaction(async (tx) => {
    const row = await ownAttempt(tx, input.studentId, input.attemptId, true);
    if (row === null) return { ok: false, reason: "not_found" };
    await closeAttempt(tx, row, input.at);
    return { ok: true, attemptId: row.id };
  });
}

/** An Attempt the sweep submitted, and whose it is (to ask for its Marking, ticket 31). */
export type SweptAttempt = { readonly attemptId: string; readonly studentId: string };

/**
 * Submit by the clock every Attempt whose deadline and grace have passed (story 78), dated at its
 * deadline. Answers those submitted; a second run finds none.
 */
export async function submitOverdueAttempts(
  db: Executor,
  at: Date,
): Promise<readonly SweptAttempt[]> {
  const cutoff = new Date(at.getTime() - GRACE_MS);
  return db
    .update(attempts)
    .set({ submittedAt: sql`${attempts.deadline}`, submittedBy: "clock" })
    .where(and(isNull(attempts.submittedAt), lt(attempts.deadline, cutoff)))
    .returning({ attemptId: attempts.id, studentId: attempts.studentId });
}
