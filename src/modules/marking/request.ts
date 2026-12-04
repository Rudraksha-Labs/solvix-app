import { randomUUID } from "node:crypto";

import { and, eq } from "drizzle-orm";

import type { Executor } from "@/lib/db";
import { finishedAttempt } from "@/modules/attempts";

import { markings } from "./tables";

/**
 * Asking for a Marking (ticket 31; spec, Writing Marking): when a Writing Module Mock is
 * submitted and the entitlement copied into its Attempt includes Writing Marking, one Marking
 * waits for each task. An Express Mock, or a copy without Writing Marking (Basic), asks for
 * none. Safe to ask twice: a task's Marking is made once.
 */

export type MarkingAsk = { readonly studentId: string; readonly attemptId: string };

async function markable(db: Executor, ask: MarkingAsk) {
  const done = await finishedAttempt(db, ask);
  if (done?.state !== "submitted" || done.test.module !== "writing") return null;
  const depth = done.copy.result.writingMarking;
  if (done.test.kind !== "module" || depth === "none") return null;
  return { tasks: done.test.writing.tasks, depth };
}

/** Makes the Attempt's Markings if it needs them; answers the ids of those still waiting. */
export async function askForMarking(
  db: Executor,
  ask: MarkingAsk,
  at: Date,
): Promise<readonly string[]> {
  const found = await markable(db, ask);
  if (found === null) return [];
  const rows = found.tasks.map((task, index) => ({
    ...{ id: randomUUID(), attemptId: ask.attemptId, studentId: ask.studentId },
    ...{ place: index + 1, task: task.task, depth: found.depth, state: "waiting", createdAt: at },
  }));
  await db.insert(markings).values(rows).onConflictDoNothing();
  const waiting = await db
    .select({ id: markings.id })
    .from(markings)
    .where(and(eq(markings.attemptId, ask.attemptId), eq(markings.state, "waiting")))
    .orderBy(markings.place);
  return waiting.map((row) => row.id);
}
