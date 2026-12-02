import { z } from "zod";

import { memoryLogger } from "@tests/support/memory-logger";

import { defineJob, defineQueueable, InvalidJobPayload } from "./job";

const CORRELATION_ID = "0b6f1f2e-3c4d-4e5f-8a9b-0c1d2e3f4a5b";

function markingJob(seen: unknown[]) {
  return defineJob({
    name: "mark-writing",
    schema: z.strictObject({ attemptId: z.uuid() }),
    handler: (data, context) => {
      seen.push({ data, correlationId: context.correlationId });
      context.logger.info("marking");
      return Promise.resolve();
    },
  });
}

describe("defineJob", () => {
  it("checks the payload when it is queued and wraps it with the correlation id", () => {
    const job = markingJob([]);
    expect(job.envelope({ attemptId: CORRELATION_ID }, CORRELATION_ID)).toEqual({
      correlationId: CORRELATION_ID,
      data: { attemptId: CORRELATION_ID },
    });
    expect(() => job.envelope({ attemptId: "1" }, CORRELATION_ID)).toThrow(InvalidJobPayload);
    expect(() => job.envelope({ attemptId: CORRELATION_ID }, "not-an-id")).toThrow(
      InvalidJobPayload,
    );
  });

  it("runs a well-formed payload with the request's correlation id on its log lines", async () => {
    const seen: unknown[] = [];
    const memory = memoryLogger();
    await markingJob(seen).handle(
      { correlationId: CORRELATION_ID, data: { attemptId: CORRELATION_ID } },
      memory.logger,
    );
    expect(seen).toEqual([{ data: { attemptId: CORRELATION_ID }, correlationId: CORRELATION_ID }]);
    expect(memory.lines()).toEqual([
      expect.objectContaining({
        message: "job started",
        job: "mark-writing",
        correlation_id: CORRELATION_ID,
      }),
      expect.objectContaining({ message: "marking", correlation_id: CORRELATION_ID }),
    ]);
  });

  it.each([
    [
      "an unknown field",
      { correlationId: CORRELATION_ID, data: { attemptId: CORRELATION_ID, admin: true } },
    ],
    [
      "a wrong field",
      { correlationId: CORRELATION_ID, data: { attemptId: "'; DROP TABLE attempts; --" } },
    ],
    ["no envelope", { attemptId: CORRELATION_ID }],
    ["nothing", null],
  ])("refuses %s, logging the job and not the values", async (_case, raw) => {
    const seen: unknown[] = [];
    const memory = memoryLogger();
    await expect(markingJob(seen).handle(raw, memory.logger)).rejects.toThrow(InvalidJobPayload);
    expect(seen).toEqual([]);
    expect(memory.lines()[0]).toMatchObject({
      level: "WARN",
      job: "mark-writing",
      reason: "invalid_input",
    });
    expect(memory.text()).not.toContain("DROP TABLE");
  });

  it("has no retries unless it asks for them", () => {
    expect(markingJob([]).retry).toBeNull();
  });

  it("carries its retries with growing waits", () => {
    const job = defineJob({
      name: "send-mail",
      schema: z.strictObject({}),
      retry: { limit: 5, delaySeconds: 60 },
      handler: () => Promise.resolve(),
    });
    expect(job.retry).toEqual({ limit: 5, delaySeconds: 60 });
  });

  it("can be defined for sending only, where the worker is not", () => {
    const job = defineQueueable({
      name: "send-mail",
      schema: z.strictObject({ attemptId: z.uuid() }),
    });
    expect(job.envelope({ attemptId: CORRELATION_ID }, CORRELATION_ID).data).toEqual({
      attemptId: CORRELATION_ID,
    });
    expect(() => job.envelope({ attemptId: "x" }, CORRELATION_ID)).toThrow(InvalidJobPayload);
  });

  it("refuses a job name that is not lower-case words joined by dashes", () => {
    const define = (): unknown =>
      defineJob({
        name: "Mark Writing",
        schema: z.strictObject({}),
        handler: () => Promise.resolve(),
      });
    expect(define).toThrow("Job names");
  });
});
