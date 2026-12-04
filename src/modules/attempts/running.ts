import { and, eq, isNull } from "drizzle-orm";

import type { Executor } from "@/lib/db";
import type { ListeningTest, ReadingTest, TestFile, WritingTest } from "@/lib/test-format";
import { testVersion } from "@/modules/question-bank";

import { pastGrace, type AttemptRow } from "./rows";
import { closeAttempt } from "./submit";
import { attempts } from "./tables";

/**
 * The Attempt a Student has in progress (stories 76 and 80): at most one. One whose time and
 * grace ran out is submitted by the clock as it is found, so a Student is never stuck in a
 * finished test (story 78).
 */

export type InProgress = {
  readonly attemptId: string;
  readonly title: string;
  readonly module: TestFile["module"];
  readonly deadline: Date;
};

/** A Test of a Module whose test screen is built. */
export type TakeableTest = ReadingTest | ListeningTest | WritingTest;

/** The Modules whose test screen is built: Reading, Listening (ticket 25) and Writing (ticket 27). */
export function takeableModule(module: TestFile["module"]): boolean {
  return module !== "speaking";
}

export function takeable(test: TestFile): test is TakeableTest {
  return takeableModule(test.module);
}

/** The version an Attempt was taken on; every Attempt has one, never deleted once taken. */
export async function versionOf(
  db: Executor,
  row: Pick<AttemptRow, "versionId">,
): Promise<TestFile> {
  const held = await testVersion(db, row.versionId);
  if (held === null) throw new Error("An Attempt's Test Version is missing.");
  return held.test;
}

/** The row of the Attempt in progress, after submitting one that ran out. */
export async function runningRow(
  db: Executor,
  studentId: string,
  at: Date,
): Promise<AttemptRow | null> {
  const [row] = await db
    .select()
    .from(attempts)
    .where(and(eq(attempts.studentId, studentId), isNull(attempts.submittedAt)));
  if (row === undefined) return null;
  if (!pastGrace(row, at)) return row;
  await closeAttempt(db, row, at);
  return null;
}

/** The Attempt in progress, for Home, the Tests page and a start page to link back to. */
export async function attemptInProgress(
  db: Executor,
  studentId: string,
  at: Date = new Date(),
): Promise<InProgress | null> {
  const row = await runningRow(db, studentId, at);
  if (row === null) return null;
  const test = await versionOf(db, row);
  return { attemptId: row.id, title: test.title, module: test.module, deadline: row.deadline };
}
