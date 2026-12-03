import { z } from "zod";

import { freshTestDatabase } from "@tests/support/database";
import { memoryLogger } from "@tests/support/memory-logger";

import { defineJob, InvalidJobPayload } from "@/lib/entry";
import { lastWorkerRun } from "@/lib/worker-heartbeat";

import {
  HEARTBEAT_CRON,
  heartbeatJob,
  scheduleJob,
  sendJob,
  startQueue,
  workOn,
  type Queue,
} from "./index";

const database = freshTestDatabase();
const CORRELATION_ID = "0b6f1f2e-3c4d-4e5f-8a9b-0c1d2e3f4a5b";
const WAIT_MS = 15_000;
const memory = memoryLogger();
let queue: Queue;

beforeAll(async () => {
  queue = await startQueue({ databaseUrl: database().url, logger: memory.logger });
});

afterAll(async () => {
  await queue.stop({ graceful: false, wait: true });
});

async function waitFor(check: () => Promise<boolean>): Promise<void> {
  const deadline = Date.now() + WAIT_MS;
  while (!(await check())) {
    if (Date.now() > deadline) throw new Error("timed out");
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
}

describe("the job queue in PostgreSQL", () => {
  it(
    "runs the heartbeat job in the worker, which records the run",
    async () => {
      const now = new Date("2026-12-02T10:00:00Z");
      const heartbeat = heartbeatJob({ db: database().db, now: () => now });
      await workOn(queue, heartbeat, memory.logger);
      await sendJob(queue, heartbeat, {}, CORRELATION_ID);
      await waitFor(async () => (await lastWorkerRun(database().db)) !== null);
      expect(await lastWorkerRun(database().db)).toEqual(now);
    },
    WAIT_MS + 5000,
  );

  it("schedules the heartbeat every minute", async () => {
    const heartbeat = heartbeatJob({ db: database().db, now: () => new Date() });
    await scheduleJob(queue, { job: heartbeat, cron: HEARTBEAT_CRON, data: {} }, CORRELATION_ID);
    const schedules = await queue.getSchedules();
    expect(schedules.map((schedule) => [schedule.name, schedule.cron])).toContainEqual([
      "worker-heartbeat",
      "* * * * *",
    ]);
  });

  it("schedules a job in a time zone when asked (the month starts in Nepal time)", async () => {
    const monthly = defineJob({
      name: "monthly-job",
      schema: z.strictObject({}),
      handler: () => Promise.resolve(),
    });
    const schedule = { job: monthly, cron: "5 0 1 * *", data: {}, tz: "Asia/Kathmandu" };
    await scheduleJob(queue, schedule, CORRELATION_ID);
    const schedules = await queue.getSchedules();
    expect(schedules.find((item) => item.name === "monthly-job")).toMatchObject({
      cron: "5 0 1 * *",
      options: { tz: "Asia/Kathmandu" },
    });
  });

  it("queues a job with its retries, each wait longer than the last", async () => {
    const job = defineJob({
      name: "retried-job",
      schema: z.strictObject({}),
      retry: { limit: 4, delaySeconds: 30 },
      handler: () => Promise.resolve(),
    });
    const id = await sendJob(queue, job, {}, CORRELATION_ID);
    const queued = id === null ? null : await queue.getJobById(job.name, id);
    expect(queued).toMatchObject({ retryLimit: 4, retryDelay: 30, retryBackoff: true });
  });

  it("refuses to queue a payload that does not fit the job's schema", async () => {
    const job = defineJob({
      name: "send-mail",
      schema: z.strictObject({ to: z.uuid() }),
      handler: () => Promise.resolve(),
    });
    await expect(sendJob(queue, job, { to: "sita@example.com" }, CORRELATION_ID)).rejects.toThrow(
      InvalidJobPayload,
    );
  });
});
