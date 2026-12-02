import { z } from "zod";

import type { Database } from "@/lib/db";
import { defineJob, type JobDefinition } from "@/lib/entry";
import { recordWorkerRun } from "@/lib/worker-heartbeat";

/** Every minute the worker records that it ran; the health address reports it (story 269). */
export const HEARTBEAT_CRON = "* * * * *";

const heartbeatSchema = z.strictObject({});

export type HeartbeatJob = JobDefinition<typeof heartbeatSchema>;

export function heartbeatJob(deps: {
  readonly db: Database;
  readonly now: () => Date;
}): HeartbeatJob {
  return defineJob({
    name: "worker-heartbeat",
    schema: heartbeatSchema,
    handler: async (_data, context) => {
      await recordWorkerRun(deps.db, deps.now());
      context.logger.debug("worker heartbeat recorded");
    },
  });
}
