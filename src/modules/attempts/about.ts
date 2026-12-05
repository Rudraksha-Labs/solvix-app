import { questionCount } from "@/lib/test-format";
import type { Executor } from "@/lib/db";

import { ownAttempt } from "./rows";
import { versionOf } from "./running";

/**
 * What a support ticket may name from an Attempt (ticket 41; story 167): the Test, the version
 * it was taken on, its title and how many questions it has (a Writing Test's tasks), for the
 * Student's own Attempt only, in progress or submitted. Nothing for anyone else's, so a report
 * can never name another Student's Attempt.
 */
export type AttemptAbout = {
  readonly testId: string;
  readonly versionId: string;
  readonly title: string;
  readonly questions: number;
};

export async function attemptAbout(
  db: Executor,
  input: { readonly studentId: string; readonly attemptId: string },
): Promise<AttemptAbout | null> {
  const row = await ownAttempt(db, input.studentId, input.attemptId);
  if (row === null) return null;
  const test = await versionOf(db, row);
  const questions = test.module === "writing" ? test.writing.tasks.length : questionCount(test);
  return { testId: row.testId, versionId: row.versionId, title: test.title, questions };
}
