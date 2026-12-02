import { memoryLogger } from "./memory-logger";

/**
 * One in-memory logger for a test file that replaces the application's logger:
 * `vi.mock("@/lib/logger/shared", () => import("@tests/support/captured-logger"))`.
 */
export const captured = memoryLogger();

export function appLogger(): typeof captured.logger {
  return captured.logger;
}
