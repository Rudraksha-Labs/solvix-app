import { memoryLogger } from "@tests/support/memory-logger";

import { EnvError } from "@/lib/env";

import { errorFields, REDACTED, SENSITIVE_KEYS, startupErrorFields } from "./logger";
import { appLogger, correlationIdFrom, newCorrelationId } from "./index";

const CORRELATION_ID = "0b6f1f2e-3c4d-4e5f-8a9b-0c1d2e3f4a5b";

describe("the standard JSON log line", () => {
  it("has level, timestamp, source, thread, thread_id, correlation_id and message, in that order", () => {
    const memory = memoryLogger("info", "worker");
    memory.logger.withCorrelationId(CORRELATION_ID).info("job done", { job: "worker-heartbeat" });
    const line = memory.lines()[0] ?? {};
    expect(Object.keys(line).slice(0, 7)).toEqual([
      "level",
      "timestamp",
      "source",
      "thread",
      "thread_id",
      "correlation_id",
      "job",
    ]);
    expect(line).toMatchObject({
      level: "INFO",
      source: "worker",
      thread: "main",
      correlation_id: CORRELATION_ID,
      message: "job done",
    });
    expect(new Date(String(line["timestamp"])).toISOString()).toBe(line["timestamp"]);
  });

  it("marks a line made outside a request with no correlation id", () => {
    const memory = memoryLogger();
    memory.logger.warn("started");
    expect(memory.lines()[0]).toMatchObject({ level: "WARN", correlation_id: "-" });
  });

  it("leaves out lines below its level", () => {
    const memory = memoryLogger("warn");
    memory.logger.debug("d");
    memory.logger.info("i");
    memory.logger.error("e");
    expect(memory.lines().map((line) => line["message"])).toEqual(["e"]);
  });
});

describe("nothing sensitive is logged (TRD, Logging)", () => {
  it.each(SENSITIVE_KEYS)("hides %s at the top level and nested", (key) => {
    const memory = memoryLogger();
    const secret = `secret-${key}-value`;
    memory.logger.info("event", {
      [key]: secret,
      user: { [key]: secret },
      request: { headers: { [key]: secret } },
    });
    expect(memory.text()).not.toContain(secret);
    expect(memory.lines()[0]).toMatchObject({ [key]: REDACTED, user: { [key]: REDACTED } });
  });

  it("logs an error's name and frames, never its message", () => {
    const fields = errorFields(new TypeError("password=hunter2 for sita@example.com"));
    expect(fields).toMatchObject({ error: "TypeError" });
    expect(JSON.stringify(fields)).not.toContain("hunter2");
    expect(String(fields.stack)).toContain("at ");
    expect(errorFields("thrown text")).toEqual({ error: "non-error thrown" });
    expect(errorFields(Object.assign(new Error("x"), { stack: undefined }))).toEqual({
      error: "Error",
      stack: "",
    });
  });

  it("says which settings stopped a start, or else only the error's frames", () => {
    expect(startupErrorFields(new EnvError(["DATABASE_URL"]))).toEqual({
      reason: "Missing or wrong environment variables: DATABASE_URL",
    });
    expect(startupErrorFields(new Error("secret"))).toMatchObject({ error: "Error" });
  });
});

describe("correlation ids", () => {
  it("keeps a well-formed id from the request and replaces anything else", () => {
    expect(correlationIdFrom(new Headers({ "x-correlation-id": CORRELATION_ID }))).toBe(
      CORRELATION_ID,
    );
    const replaced = correlationIdFrom(new Headers({ "x-correlation-id": "<script>" }));
    expect(replaced).not.toBe("<script>");
    expect(replaced).toMatch(/^[0-9a-f-]{36}$/);
    expect(newCorrelationId()).not.toBe(newCorrelationId());
  });
});

describe("appLogger", () => {
  it("is one logger for the application", () => {
    expect(appLogger()).toBe(appLogger());
  });
});
