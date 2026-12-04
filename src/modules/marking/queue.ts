import type { Executor } from "@/lib/db";
import { sendJob, type Queue } from "@/lib/jobs";

import { MARK_WRITING } from "./job";
import { askForMarking, type MarkingAsk } from "./request";

/**
 * After a submit (ticket 31; ADR 0008): ask for the Attempt's Markings and queue a job for each
 * one still waiting, so the request returns at once and the worker marks them. Used after the
 * Student's own Submit and after the clock's. The queue is reached only when there is a job to
 * queue. Answers how many were queued.
 */
export async function queueMarking(
  deps: { readonly db: Executor; readonly queue: () => Promise<Queue> },
  ask: MarkingAsk & { readonly at: Date },
  correlationId: string,
): Promise<number> {
  const waiting = await askForMarking(deps.db, ask, ask.at);
  if (waiting.length === 0) return 0;
  const queue = await deps.queue();
  for (const markingId of waiting) await sendJob(queue, MARK_WRITING, { markingId }, correlationId);
  return waiting.length;
}
