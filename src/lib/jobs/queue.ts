import PgBoss from "pg-boss";
import type { z } from "zod";

import type { EntrySchema, JobDefinition, JobRetry, QueueableJob } from "@/lib/entry";
import { errorFields, type Logger } from "@/lib/logger";

/**
 * The job queue (ADR 0008): pg-boss keeps its jobs in our own PostgreSQL. The application sends
 * jobs; the worker process, started from the same image, runs them. Every job must be safe to
 * run twice, because a retried job may have partly run before.
 */

export type Queue = PgBoss;

export type QueueOptions = {
  readonly databaseUrl: string;
  readonly logger: Logger;
};

export async function startQueue(options: QueueOptions): Promise<Queue> {
  const boss = new PgBoss({
    connectionString: options.databaseUrl,
    application_name: "solvix-queue",
  });
  boss.on("error", (error) => {
    options.logger.error("job queue error", errorFields(error));
  });
  await boss.start();
  return boss;
}

/** Run this job's queued payloads in this process (the worker). */
export async function workOn<S extends EntrySchema>(
  queue: Queue,
  job: JobDefinition<S>,
  logger: Logger,
): Promise<void> {
  await queue.createQueue(job.name);
  await queue.work(job.name, async (batch) => {
    for (const item of batch) await job.handle(item.data, logger);
  });
}

function retryOptions(retry: JobRetry | null): PgBoss.SendOptions {
  if (retry === null) return {};
  return { retryLimit: retry.limit, retryDelay: retry.delaySeconds, retryBackoff: true };
}

/**
 * Queue one run of the job, its payload checked first, with the job's retries; to start after so
 * many seconds when given.
 */
export async function sendJob<S extends EntrySchema>(
  queue: Queue,
  job: QueueableJob<S>,
  data: z.input<S>,
  correlationId: string,
  startAfterSeconds?: number,
): Promise<string | null> {
  await queue.createQueue(job.name);
  const later = startAfterSeconds === undefined ? {} : { startAfter: startAfterSeconds };
  return queue.send(job.name, job.envelope(data, correlationId), {
    ...retryOptions(job.retry),
    ...later,
  });
}

export type JobSchedule<S extends EntrySchema> = {
  readonly job: JobDefinition<S>;
  readonly cron: string;
  readonly data: z.input<S>;
  /** The time zone the cron is read in (an IANA name); UTC when absent. */
  readonly tz?: string;
};

/** Run the job on a cron schedule (UTC, or the given time zone), with the payload checked now. */
export async function scheduleJob<S extends EntrySchema>(
  queue: Queue,
  schedule: JobSchedule<S>,
  correlationId: string,
): Promise<void> {
  await queue.createQueue(schedule.job.name);
  await queue.schedule(
    schedule.job.name,
    schedule.cron,
    schedule.job.envelope(schedule.data, correlationId),
    schedule.tz === undefined ? {} : { tz: schedule.tz },
  );
}
