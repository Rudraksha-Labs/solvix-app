import { z } from "zod";

import type { LogLevel } from "@/lib/env";
// The logger file itself, not the index: tests mock the index's shared logger with this one.
import { createLogger, type Logger, type Source } from "@/lib/logger/logger";

/** A real logger that keeps its JSON lines in memory, so a test can read what was logged. */
export type MemoryLogger = {
  readonly logger: Logger;
  readonly lines: () => Record<string, unknown>[];
  readonly text: () => string;
};

const lineSchema = z.record(z.string(), z.unknown());

export function memoryLogger(level: LogLevel = "debug", source: Source = "app"): MemoryLogger {
  const written: string[] = [];
  const destination = {
    write: (line: string): void => {
      written.push(line);
    },
  };
  return {
    logger: createLogger({ source, level, destination }),
    lines: () => written.map((line) => lineSchema.parse(JSON.parse(line))),
    text: () => written.join(""),
  };
}
