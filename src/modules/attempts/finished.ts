import { z } from "zod";

import type { Executor } from "@/lib/db";
import { bandTablesSetting, type BandTable } from "@/lib/forms/band-tables";
import type { TestFile } from "@/lib/test-format";
import { entitlementCopy, type EntitlementCopy } from "@/modules/entitlements";

import { answersOf, ownAttempt } from "./rows";
import { versionOf } from "./running";

/**
 * A submitted Attempt as its Result is built from (ticket 23; spec, Results): the Test Version it
 * was taken on, the answers given, the entitlement copied at the start and the band table kept
 * with it. Each is fixed once submitted, so the Result never changes. Only the Student's own
 * Attempt; one still in progress says so.
 */

export type FinishedAttempt =
  | { readonly state: "running"; readonly attemptId: string }
  | {
      readonly state: "submitted";
      readonly attemptId: string;
      readonly testId: string;
      /** The Test Version it was taken on (its files, such as a Writing task's picture); null in a preview. */
      readonly versionId: string | null;
      readonly module: TestFile["module"];
      readonly kind: TestFile["kind"];
      readonly test: TestFile;
      readonly startedAt: Date;
      readonly submittedAt: Date;
      readonly submittedBy: "student" | "clock";
      readonly answers: Readonly<Record<number, string>>;
      readonly copy: EntitlementCopy;
      readonly bandTable: BandTable | null;
    };

const submittedBy = z.enum(["student", "clock"]);
const keptTable = bandTablesSetting.shape.reading.nullable();

export async function finishedAttempt(
  db: Executor,
  input: { readonly studentId: string; readonly attemptId: string },
): Promise<FinishedAttempt | null> {
  const row = await ownAttempt(db, input.studentId, input.attemptId);
  if (row === null) return null;
  if (row.submittedAt === null) return { state: "running", attemptId: row.id };
  const test = await versionOf(db, row);
  return {
    state: "submitted",
    attemptId: row.id,
    testId: row.testId,
    versionId: row.versionId,
    module: test.module,
    kind: test.kind,
    test,
    startedAt: row.recordingStartedAt ?? row.startedAt,
    submittedAt: row.submittedAt,
    submittedBy: submittedBy.parse(row.submittedBy),
    answers: await answersOf(db, row.id),
    copy: entitlementCopy.parse(row.entitlement),
    bandTable: keptTable.parse(row.bandTable),
  };
}
