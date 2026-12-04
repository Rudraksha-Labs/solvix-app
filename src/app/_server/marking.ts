import "server-only";

import { getDatabase } from "@/lib/db";
import { sendJob } from "@/lib/jobs";
import { MARK_WRITING, queueMarking } from "@/modules/marking";

import { appQueue } from "./accounts";

/**
 * Where the application puts Marking together (ADR 0001 and 0008): after a Student submits, the
 * Attempt's Markings are asked for and queued for the worker, so the request returns at once.
 * Nothing is queued for an Attempt that needs no Marking.
 */
export async function queueMyMarking(
  ask: { readonly studentId: string; readonly attemptId: string },
  correlationId: string,
): Promise<number> {
  const deps = { db: getDatabase(), queue: appQueue };
  return queueMarking(deps, { ...ask, at: new Date() }, correlationId);
}

/** Queues one Marking's job again, after an Admin's "Run again" (ticket 32; story 249). */
export async function queueMarkingAgain(markingId: string, correlationId: string): Promise<void> {
  await sendJob(await appQueue(), MARK_WRITING, { markingId }, correlationId);
}
