import { getEnv } from "@/lib/env";
import { appLogger, createLogger, startupErrorFields } from "@/lib/logger";

/**
 * Parse the environment now; on a wrong one, log which names are wrong (never their values) and
 * stop the process. Next.js would otherwise stay up and answer every request with an error.
 */
export function checkEnvironmentAtStart(): void {
  try {
    getEnv();
  } catch (error) {
    const logger = createLogger({ source: "app", level: "error" });
    logger.error("application could not start", startupErrorFields(error));
    process.exit(1);
  }
  appLogger().info("application started");
}
