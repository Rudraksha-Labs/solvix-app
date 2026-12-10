import type { Database } from "@/lib/db";
import type { WritingTask } from "@/lib/test-format";
import { finishedAttempt } from "@/modules/attempts";

import type { Claimed } from "./claim";
import type { ChecklistRequest } from "./provider/checklist";

/**
 * What one Writing task is marked from (tickets 31 and 32): the task, the Student's answer, the
 * Test's title, and the task's picture when it has one (owner, 9 December 2026: sent to the AI
 * Provider beside the answer, so it can check what the answer reports).
 */

/** A task's picture as sent: its bytes and real type. */
export type Picture = NonNullable<ChecklistRequest["picture"]>;

/** Reads a picture kept with a Test Version; the worker passes the Question Bank's reader. */
export type PictureOf = (input: {
  readonly versionId: string;
  readonly name: string;
}) => Promise<Picture | null>;

export type Material = {
  readonly task: WritingTask;
  readonly answer: string;
  readonly title: string;
  readonly picture: Picture | null;
};

async function pictureOf(
  read: PictureOf | undefined,
  versionId: string | null,
  name: string | undefined,
): Promise<Picture | null> {
  if (read === undefined || versionId === null || name === undefined) return null;
  return read({ versionId, name });
}

/** The material of a submitted Writing Attempt's task; null when there is none to mark. */
export async function materialOf(
  db: Database,
  read: PictureOf | undefined,
  marking: Claimed,
): Promise<Material | null> {
  const done = await finishedAttempt(db, marking);
  if (done?.state !== "submitted" || done.test.module !== "writing") return null;
  const task = done.test.writing.tasks[marking.place - 1];
  if (task === undefined) return null;
  const picture = await pictureOf(read, done.versionId, task.image);
  return { task, answer: done.answers[marking.place] ?? "", title: done.test.title, picture };
}
