import { and, asc, desc, eq, isNotNull } from "drizzle-orm";

import type { Executor } from "@/lib/db";

import { submittedFrom, type SubmittedAttempt } from "./finished-all";
import { idSchema } from "./rows";
import { attempts } from "./tables";

/**
 * Retakes (ticket 35; stories 66, 70, 137 and 140): one Student's submitted Attempts on one Test,
 * newest first, as a Result's comparison and the start page read them; and the order in which
 * every one of the Student's Attempts was submitted, for "attempt 2 of 2". Another Student's are
 * never read.
 */

export type FinishedOfTestInput = { readonly studentId: string; readonly testId: string };

/** The Student's submitted Attempts on one Test, newest first. */
export async function finishedAttemptsOfTest(
  db: Executor,
  input: FinishedOfTestInput,
): Promise<readonly SubmittedAttempt[]> {
  if (!idSchema.safeParse(input.testId).success) return [];
  const rows = await db
    .select()
    .from(attempts)
    .where(
      and(
        eq(attempts.studentId, input.studentId),
        eq(attempts.testId, input.testId),
        isNotNull(attempts.submittedAt),
      ),
    )
    .orderBy(desc(attempts.submittedAt), desc(attempts.startedAt), desc(attempts.id));
  return submittedFrom(db, rows);
}

export type SubmittedOrder = { readonly attemptId: string; readonly testId: string };

/** Every submitted Attempt of the Student, oldest first: only which Test, nothing else. */
export async function submittedOrder(
  db: Executor,
  studentId: string,
): Promise<readonly SubmittedOrder[]> {
  return db
    .select({ attemptId: attempts.id, testId: attempts.testId })
    .from(attempts)
    .where(and(eq(attempts.studentId, studentId), isNotNull(attempts.submittedAt)))
    .orderBy(asc(attempts.submittedAt), asc(attempts.startedAt), asc(attempts.id));
}
