import { isMainThread, threadId } from "node:worker_threads";

import pino, { type DestinationStream } from "pino";

import { EnvError, type LogLevel } from "@/lib/env";

/**
 * The standard JSON log line (TRD, Logging), the format the consultancy CRM uses:
 * `level, timestamp, source, thread, thread_id, correlation_id, message`, then any fields.
 * Sensitive fields are replaced by "[redacted]" wherever they appear in the first three levels.
 */

export type Source = "app" | "worker" | "migrate";

/** What a line may carry besides its message. Never a person's name, email or what they typed. */
export type LogFields = Readonly<
  Partial<{
    method: string;
    path: string;
    status: number;
    durationMs: number;
    job: string;
    reason: string;
    error: string;
    stack: string;
    count: number;
  }> &
    Record<string, unknown>
>;

export type Logger = {
  debug: (message: string, fields?: LogFields) => void;
  info: (message: string, fields?: LogFields) => void;
  warn: (message: string, fields?: LogFields) => void;
  error: (message: string, fields?: LogFields) => void;
  /** The same logger with this correlation id on every line. */
  withCorrelationId: (correlationId: string) => Logger;
};

export type LoggerOptions = {
  source: Source;
  level: LogLevel;
  destination?: DestinationStream;
};

export const REDACTED = "[redacted]";

/** Never logged (TRD, Logging): secrets, codes, what Students typed or sent, and who they are. */
export const SENSITIVE_KEYS = [
  "password",
  "passwordHash",
  "code",
  "token",
  "sessionToken",
  "secret",
  "apiKey",
  "authorization",
  "cookie",
  "answer",
  "answers",
  "proof",
  "email",
  "name",
  "body",
  "text",
] as const;

const REDACT_PATHS = SENSITIVE_KEYS.flatMap((key) => [key, `*.${key}`, `*.*.${key}`]);
const NO_CORRELATION_ID = "-";

type Write = (level: LogLevel) => (message: string, fields?: LogFields) => void;

function wrap(logger: pino.Logger, correlationId: string): Logger {
  const write: Write = (level) => (message, fields) => {
    logger[level]({ correlation_id: correlationId, ...fields }, message);
  };
  return {
    debug: write("debug"),
    info: write("info"),
    warn: write("warn"),
    error: write("error"),
    withCorrelationId: (id) => wrap(logger, id),
  };
}

export function createLogger(options: LoggerOptions): Logger {
  const base = {
    source: options.source,
    thread: isMainThread ? "main" : "worker-thread",
    thread_id: threadId,
  };
  const logger = pino(
    {
      level: options.level,
      base,
      messageKey: "message",
      timestamp: () => `,"timestamp":"${new Date().toISOString()}"`,
      formatters: { level: (label) => ({ level: label.toUpperCase() }) },
      redact: { paths: REDACT_PATHS, censor: REDACTED },
    },
    options.destination ?? pino.destination({ dest: 1, sync: true }),
  );
  return wrap(logger, NO_CORRELATION_ID);
}

const STACK_FRAME = /^\s+at /;

/** An error's name and stack frames, without its message, which may hold what a person typed. */
export function errorFields(error: unknown): LogFields {
  if (!(error instanceof Error)) return { error: "non-error thrown" };
  const frames = (error.stack ?? "").split("\n").filter((line) => STACK_FRAME.test(line));
  return { error: error.name, stack: frames.join("\n") };
}

/** Why a process could not start: the names of wrong settings (never values), or the error's frames. */
export function startupErrorFields(error: unknown): LogFields {
  return error instanceof EnvError ? { reason: error.message } : errorFields(error);
}
