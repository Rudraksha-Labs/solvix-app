import { and, desc, eq, inArray, isNotNull } from "drizzle-orm";
import { z } from "zod";

import type { Executor } from "@/lib/db";
import { bandTablesSetting } from "@/lib/forms/band-tables";
import type { TestFile } from "@/lib/test-format";
import { entitlementCopy } from "@/modules/entitlements";

import type { FinishedAttempt } from "./finished";
import type { AttemptRow } from "./rows";
import { versionOf } from "./running";
import { attemptAnswers, attempts } from "./tables";

/**
 * Every submitted Attempt of one Student, newest first (ticket 24): what the Tests page's
 * "Taken" badges, counts and scores are worked out from, by the Results module. Read in a few
 * queries, whatever the number of Attempts; another Student's Attempts are never read.
 */

export type SubmittedAttempt = Extract<FinishedAttempt, { state: "submitted" }>;

const submittedBy = z.enum(["student", "clock"]);
const keptTable = bandTablesSetting.shape.reading.nullable();

/** The answers of many Attempts, by Attempt and question number. */
async function answersByAttempt(
  db: Executor,
  attemptIds: readonly string[],
): Promise<ReadonlyMap<string, Record<number, string>>> {
  const byAttempt = new Map<string, Record<number, string>>();
  if (attemptIds.length === 0) return byAttempt;
  const rows = await db
    .select()
    .from(attemptAnswers)
    .where(inArray(attemptAnswers.attemptId, [...attemptIds]));
  for (const row of rows)
    byAttempt.set(row.attemptId, { ...byAttempt.get(row.attemptId), [row.number]: row.value });
  return byAttempt;
}

/** Each version taken, read once however many Attempts were taken on it. */
async function versionsOf(
  db: Executor,
  rows: readonly AttemptRow[],
): Promise<ReadonlyMap<string, TestFile>> {
  const ids = [...new Set(rows.map((row) => row.versionId))];
  const pairs = await Promise.all(
    ids.map(async (versionId) => [versionId, await versionOf(db, { versionId })] as const),
  );
  return new Map(pairs);
}

function submittedOf(
  row: AttemptRow,
  test: TestFile,
  answers: Readonly<Record<number, string>>,
): SubmittedAttempt {
  return {
    ...{ state: "submitted", attemptId: row.id, testId: row.testId, test, answers },
    versionId: row.versionId,
    ...{ module: test.module, kind: test.kind, startedAt: row.recordingStartedAt ?? row.startedAt },
    submittedAt: row.submittedAt ?? row.deadline,
    submittedBy: submittedBy.parse(row.submittedBy),
    copy: entitlementCopy.parse(row.entitlement),
    bandTable: keptTable.parse(row.bandTable),
  };
}

/** Submitted Attempts from their rows, in the rows' order, read in a few queries. */
export async function submittedFrom(
  db: Executor,
  rows: readonly AttemptRow[],
): Promise<readonly SubmittedAttempt[]> {
  const [answers, versions] = await Promise.all([
    answersByAttempt(
      db,
      rows.map((row) => row.id),
    ),
    versionsOf(db, rows),
  ]);
  return rows.flatMap((row) => {
    const test = versions.get(row.versionId);
    return test === undefined ? [] : [submittedOf(row, test, answers.get(row.id) ?? {})];
  });
}

/** The Student's submitted Attempts, newest first. */
export async function finishedAttempts(
  db: Executor,
  studentId: string,
): Promise<readonly SubmittedAttempt[]> {
  const rows = await db
    .select()
    .from(attempts)
    .where(and(eq(attempts.studentId, studentId), isNotNull(attempts.submittedAt)))
    .orderBy(desc(attempts.submittedAt), desc(attempts.startedAt));
  return submittedFrom(db, rows);
}
