import { z } from "zod";

import type { Database } from "@/lib/db";
import { defineJob, defineQueueable, type JobDefinition } from "@/lib/entry";

import { submitOverdueAttempts, type SweptAttempt } from "./submit";

/**
 * Every minute (story 78; ADR 0004 and 0008): every Attempt past its deadline is submitted by the
 * server, whether or not a page is open, and then handed on (the worker asks for each one's
 * Marking, ticket 31). Safe to run twice.
 */
export const OVERDUE_ATTEMPTS_CRON = "* * * * *";

const overdueAttemptsSchema = z.strictObject({});

const OVERDUE_ATTEMPTS_SPEC = { name: "overdue-attempts", schema: overdueAttemptsSchema };

/** The job as the sending side sees it. */
export const OVERDUE_ATTEMPTS = defineQueueable(OVERDUE_ATTEMPTS_SPEC);

export type OverdueAttemptsDeps = {
  readonly db: Database;
  readonly now: () => Date;
  /** What follows a submit by the clock, as it follows the Student's own Submit. */
  readonly afterSubmit?: (
    submitted: readonly SweptAttempt[],
    correlationId: string,
  ) => Promise<void>;
};

export function overdueAttemptsJob(
  deps: OverdueAttemptsDeps,
): JobDefinition<typeof overdueAttemptsSchema> {
  return defineJob({
    ...OVERDUE_ATTEMPTS_SPEC,
    handler: async (_data, context) => {
      const submitted = await submitOverdueAttempts(deps.db, deps.now());
      context.logger.info("overdue attempts submitted", { submitted: submitted.length });
      if (submitted.length > 0) await deps.afterSubmit?.(submitted, context.correlationId);
    },
  });
}
