import { and, eq, inArray, sql } from "drizzle-orm";

import type { Database, Executor } from "@/lib/db";
import { groupsOf } from "@/lib/test-format";

import { ownAttempt, pastGrace } from "./rows";
import { versionOf } from "./running";
import { attemptAnswers } from "./tables";

/**
 * Saving answers as they are given (stories 74 and 75): accepted only for the Student's own
 * Attempt in progress, within its deadline plus 30 seconds (ADR 0004). A save may carry several
 * answers (those kept in the browser while offline); it is taken whole or not at all. An empty
 * answer clears the question. Each save answers the deadline and the server's time.
 */

export type AnswerInput = { readonly number: number; readonly value: string };

export type SaveInput = {
  readonly studentId: string;
  readonly attemptId: string;
  readonly answers: readonly AnswerInput[];
  readonly at: Date;
};

export type SaveResult =
  | { readonly ok: true; readonly deadline: Date; readonly now: Date }
  | { readonly ok: false; readonly reason: "not_found" | "closed" | "unknown_question" };

/** A version's question numbers never change once taken, so they are kept once read. */
const numbersByVersion = new Map<string, ReadonlySet<number>>();
const KEPT_VERSIONS = 500;

async function questionNumbers(db: Executor, versionId: string): Promise<ReadonlySet<number>> {
  const kept = numbersByVersion.get(versionId);
  if (kept !== undefined) return kept;
  const test = await versionOf(db, { versionId });
  const numbers = new Set(groupsOf(test).flatMap((group) => group.questions.map((q) => q.number)));
  if (numbersByVersion.size >= KEPT_VERSIONS) numbersByVersion.clear();
  numbersByVersion.set(versionId, numbers);
  return numbers;
}

async function writeAnswers(db: Executor, attemptId: string, input: SaveInput): Promise<void> {
  const given = input.answers.filter((answer) => answer.value !== "");
  const cleared = input.answers.filter((answer) => answer.value === "").map((a) => a.number);
  if (given.length > 0)
    await db
      .insert(attemptAnswers)
      .values(given.map((answer) => ({ attemptId, ...answer, savedAt: input.at })))
      .onConflictDoUpdate({
        target: [attemptAnswers.attemptId, attemptAnswers.number],
        set: { value: sql`excluded.value`, savedAt: sql`excluded.saved_at` },
      });
  if (cleared.length > 0)
    await db
      .delete(attemptAnswers)
      .where(and(eq(attemptAnswers.attemptId, attemptId), inArray(attemptAnswers.number, cleared)));
}

export async function saveAnswers(db: Database, input: SaveInput): Promise<SaveResult> {
  return db.transaction(async (tx): Promise<SaveResult> => {
    const row = await ownAttempt(tx, input.studentId, input.attemptId, true);
    if (row === null) return { ok: false, reason: "not_found" };
    if (row.submittedAt !== null || pastGrace(row, input.at))
      return { ok: false, reason: "closed" };
    const numbers = await questionNumbers(tx, row.versionId);
    if (input.answers.some((answer) => !numbers.has(answer.number)))
      return { ok: false, reason: "unknown_question" };
    await writeAnswers(tx, row.id, input);
    return { ok: true, deadline: row.deadline, now: input.at };
  });
}
