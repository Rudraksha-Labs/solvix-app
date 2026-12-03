import { z } from "zod";

import type { Database } from "@/lib/db";
import { defineJob, defineQueueable, type JobDefinition } from "@/lib/entry";
import type { NotificationInput } from "@/lib/forms/notifications";
import { NEPAL_TIME_ZONE, nepalMonth } from "@/lib/time";

import { notifyMany } from "./notifications";

/**
 * The monthly notification (stories 50 and 55): on the first day of each calendar month, Nepal
 * time, every Student is told their Monthly Allowance has started again. The month is the
 * once-key, so running the job twice tells nobody twice.
 */
export const ALLOWANCE_RESTARTED_CRON = "5 0 1 * *";
export const ALLOWANCE_RESTARTED_TIME_ZONE = NEPAL_TIME_ZONE;

const allowanceRestartedSchema = z.strictObject({});

const ALLOWANCE_RESTARTED_SPEC = { name: "allowance-restarted", schema: allowanceRestartedSchema };

/** The job as the sending side sees it (a run can be queued by hand: it is safe to run twice). */
export const ALLOWANCE_RESTARTED = defineQueueable(ALLOWANCE_RESTARTED_SPEC);

export type AllowanceRestartedDeps = {
  readonly db: Database;
  readonly now: () => Date;
  /** Every Student's id (Accounts). */
  readonly studentIds: () => Promise<readonly string[]>;
};

/** The news itself; the month is its once-key. */
function allowanceNews(month: string): NotificationInput {
  return {
    kind: "allowance",
    title: "A new month has started",
    text: "Your Monthly Allowance has started again.",
    link: "/tests",
    onceKey: `allowance:${month}`,
  };
}

export function allowanceRestartedJob(
  deps: AllowanceRestartedDeps,
): JobDefinition<typeof allowanceRestartedSchema> {
  return defineJob({
    ...ALLOWANCE_RESTARTED_SPEC,
    handler: async (_data, context) => {
      const at = deps.now();
      const month = nepalMonth(at);
      const students = await deps.studentIds();
      const result = await notifyMany(deps.db, students, allowanceNews(month), at);
      context.logger.info("allowance notifications written", {
        month,
        students: students.length,
        written: result.ok ? result.written : 0,
      });
    },
  });
}
