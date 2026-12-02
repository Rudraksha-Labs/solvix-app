import { getEnv } from "@/lib/env";

import { createLogger, type Logger } from "./logger";

let shared: Logger | undefined;

/** The application's logger, set up from the checked environment on first use. */
export function appLogger(): Logger {
  shared ??= createLogger({ source: "app", level: getEnv().LOG_LEVEL });
  return shared;
}
