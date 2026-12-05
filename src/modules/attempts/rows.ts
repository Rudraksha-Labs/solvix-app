import { and, eq } from "drizzle-orm";
import { z } from "zod";

import type { Executor } from "@/lib/db";

import { attemptAnswers, attempts } from "./tables";

/**
 * Reading an Attempt for the Student it belongs to, and the rules of its clock (ADR 0004): the
 * deadline is the start plus the length, and a save is still taken for 30 seconds after it, for
 * a slow connection. After that the Attempt is the clock's to submit.
 */

export const GRACE_MS = 30 * 1000;

export type AttemptRow = typeof attempts.$inferSelect;

export const idSchema = z.uuid();

/** The Attempt, only when it is this Student's; null for anyone else's or an unknown id. */
export async function ownAttempt(
  db: Executor,
  studentId: string,
  attemptId: string,
  lock = false,
): Promise<AttemptRow | null> {
  if (!idSchema.safeParse(attemptId).success) return null;
  const query = db
    .select()
    .from(attempts)
    .where(and(eq(attempts.id, attemptId), eq(attempts.studentId, studentId)));
  const [row] = lock ? await query.for("update") : await query;
  return row ?? null;
}

/** Whether the time and its grace have run out at this moment. */
export function pastGrace(row: Pick<AttemptRow, "deadline">, at: Date): boolean {
  return at.getTime() > row.deadline.getTime() + GRACE_MS;
}

/** The Attempt's answers by question number. */
export async function answersOf(
  db: Executor,
  attemptId: string,
): Promise<Readonly<Record<number, string>>> {
  const rows = await db
    .select({ number: attemptAnswers.number, value: attemptAnswers.value })
    .from(attemptAnswers)
    .where(eq(attemptAnswers.attemptId, attemptId));
  return Object.fromEntries(rows.map((row) => [row.number, row.value]));
}
