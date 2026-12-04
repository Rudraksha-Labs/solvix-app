import { z } from "zod";

import { defineJob, defineQueueable, type JobDefinition } from "@/lib/entry";

import { MARKING_MAX_TRIES, markWriting, type MarkingDeps } from "./run";

/**
 * The Marking job (ticket 31; ADR 0008): one run marks one task, queued when the Attempt is
 * submitted. The queue tries again with growing waits (30 s, then twice the wait before); the
 * Marking's own count of tries decides when it is Failed, so the queue's retries are one more.
 */

const FIRST_WAIT_SECONDS = 30;

const markWritingSchema = z.strictObject({ markingId: z.uuid() });

const MARK_WRITING_SPEC = {
  name: "mark-writing",
  schema: markWritingSchema,
  retry: { limit: MARKING_MAX_TRIES, delaySeconds: FIRST_WAIT_SECONDS },
};

/** The job as the application queues it. */
export const MARK_WRITING = defineQueueable(MARK_WRITING_SPEC);

export function markWritingJob(deps: MarkingDeps): JobDefinition<typeof markWritingSchema> {
  return defineJob({
    ...MARK_WRITING_SPEC,
    handler: (data, context) => markWriting(deps, data.markingId, context),
  });
}
