import { z } from "zod";

import type { Executor } from "@/lib/db";
import type { TestFile } from "@/lib/test-format";
import { markAnswers, type MarkedQuestion } from "@/modules/objective-marking";

import { answersOf, ownAttempt } from "./rows";
import { versionOf } from "./running";

/**
 * After submitting, each question right or wrong (ticket 19's plain page; the Result itself is
 * ticket 23's). Only for the Student's own Attempt; an Attempt still in progress says so.
 */

export type AttemptReview =
  | { readonly state: "running"; readonly attemptId: string }
  | {
      readonly state: "submitted";
      readonly attemptId: string;
      readonly title: string;
      readonly module: TestFile["module"];
      readonly kind: TestFile["kind"];
      readonly submittedAt: Date;
      readonly submittedBy: "student" | "clock";
      readonly right: number;
      readonly total: number;
      readonly questions: readonly MarkedQuestion[];
    };

const submittedBy = z.enum(["student", "clock"]);

export async function attemptReview(
  db: Executor,
  input: { readonly studentId: string; readonly attemptId: string },
): Promise<AttemptReview | null> {
  const row = await ownAttempt(db, input.studentId, input.attemptId);
  if (row === null) return null;
  if (row.submittedAt === null) return { state: "running", attemptId: row.id };
  const test = await versionOf(db, row);
  const questions = markAnswers(test, await answersOf(db, row.id));
  return {
    state: "submitted",
    attemptId: row.id,
    title: test.title,
    module: test.module,
    kind: test.kind,
    submittedAt: row.submittedAt,
    submittedBy: submittedBy.parse(row.submittedBy),
    right: questions.filter((question) => question.right).length,
    total: questions.length,
    questions,
  };
}
