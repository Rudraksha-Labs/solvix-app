import type { Executor } from "@/lib/db";
import type { ReadingTest } from "@/lib/test-format";

import { answersOf, ownAttempt, pastGrace } from "./rows";
import { takeable, versionOf } from "./running";
import { readingSheet, type ReadingSheet } from "./sheet";
import { closeAttempt } from "./submit";

/**
 * Opening an Attempt (story 76): on any device, the same Attempt with its answers and the time
 * really left, as the server's deadline and the server's time (ADR 0004). The Test comes as its
 * sheet, never with its answers (story 85). Opened after its time ran out, it is submitted.
 */

export type RunningAttempt = {
  readonly state: "running";
  readonly attemptId: string;
  readonly title: string;
  readonly module: ReadingTest["module"];
  readonly kind: ReadingTest["kind"];
  /** The timer's length in minutes, for its five-minute warning. */
  readonly minutes: number;
  readonly deadline: Date;
  readonly now: Date;
  readonly sheet: ReadingSheet;
  readonly answers: Readonly<Record<number, string>>;
};

export type OpenAttempt =
  { readonly state: "submitted"; readonly attemptId: string } | RunningAttempt;

export type OpenInput = {
  readonly studentId: string;
  readonly attemptId: string;
  readonly at: Date;
};

/** The Attempt for its own Student; null for anyone else's or an unknown id. */
export async function openAttempt(db: Executor, input: OpenInput): Promise<OpenAttempt | null> {
  const row = await ownAttempt(db, input.studentId, input.attemptId);
  if (row === null) return null;
  const submitted = { state: "submitted", attemptId: row.id } as const;
  if (row.submittedAt !== null) return submitted;
  if (pastGrace(row, input.at)) {
    await closeAttempt(db, row, input.at);
    return submitted;
  }
  const test = await versionOf(db, row);
  if (!takeable(test)) throw new Error("This Module's test screen is not built yet.");
  return {
    state: "running",
    attemptId: row.id,
    title: test.title,
    module: test.module,
    kind: test.kind,
    minutes: row.seconds / 60,
    deadline: row.deadline,
    now: input.at,
    sheet: readingSheet(test),
    answers: await answersOf(db, row.id),
  };
}
