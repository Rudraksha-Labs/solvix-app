import { and, eq, inArray, sql } from "drizzle-orm";

import type { Database, Executor } from "@/lib/db";
import { ANSWER_MAX, WRITING_MAX } from "@/lib/forms/attempts";
import { groupsOf, type TestFile } from "@/lib/test-format";

import { ownAttempt, pastGrace } from "./rows";
import { versionOf } from "./running";
import { attemptAnswers } from "./tables";

/**
 * Saving answers as they are given (stories 74 and 75): accepted only for the Student's own
 * Attempt in progress, within its deadline plus 30 seconds (ADR 0004). A save may carry several
 * answers (those kept in the browser while offline); it is taken whole or not at all. An empty
 * answer clears the question. Each save answers the deadline and the server's time. A Writing
 * Attempt (ticket 27) saves each task's whole text under the task's place in the Test (1 or 2),
 * up to the longest a text may be; any other answer is a few words at most.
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
  | {
      readonly ok: false;
      readonly reason: "not_found" | "closed" | "unknown_question" | "too_long";
    };

/** What a version takes: its question (or task) numbers and the longest answer to each. */
type Takes = { readonly numbers: ReadonlySet<number>; readonly longest: number };

/** A version's numbers never change once taken, so they are kept once read. */
const takesByVersion = new Map<string, Takes>();
const KEPT_VERSIONS = 500;

function takesOf(test: TestFile): Takes {
  if (test.module === "writing")
    return { numbers: new Set(test.writing.tasks.map((_, i) => i + 1)), longest: WRITING_MAX };
  const numbers = groupsOf(test).flatMap((group) => group.questions.map((q) => q.number));
  return { numbers: new Set(numbers), longest: ANSWER_MAX };
}

async function versionTakes(db: Executor, versionId: string): Promise<Takes> {
  const kept = takesByVersion.get(versionId);
  if (kept !== undefined) return kept;
  const takes = takesOf(await versionOf(db, { versionId }));
  if (takesByVersion.size >= KEPT_VERSIONS) takesByVersion.clear();
  takesByVersion.set(versionId, takes);
  return takes;
}

/** Why these answers cannot be kept for this version, or null when they can. */
function refusal(takes: Takes, answers: readonly AnswerInput[]): SaveResult | null {
  if (answers.some((answer) => !takes.numbers.has(answer.number)))
    return { ok: false, reason: "unknown_question" };
  if (answers.some((answer) => answer.value.length > takes.longest))
    return { ok: false, reason: "too_long" };
  return null;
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
    const refused = refusal(await versionTakes(tx, row.versionId), input.answers);
    if (refused !== null) return refused;
    await writeAnswers(tx, row.id, input);
    return { ok: true, deadline: row.deadline, now: input.at };
  });
}
