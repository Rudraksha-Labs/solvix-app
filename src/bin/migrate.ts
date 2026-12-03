// The migrate step (TRD, Deployment): `node dist/migrate.cjs` runs every migration not yet run,
// then creates the first Admin from the deploy values when no account has that email (story
// 173), then exits. compose.yaml runs it before the application and the worker start. A problem
// with the first Admin is logged and never stops the deploy.
import { connectDatabase, runMigrations } from "@/lib/db";
import { getEnv } from "@/lib/env";
import { createLogger, startupErrorFields } from "@/lib/logger";

import { firstAdminStep } from "./first-admin-step";

async function main(): Promise<void> {
  const env = getEnv();
  const logger = createLogger({ source: "migrate", level: env.LOG_LEVEL });
  const connection = connectDatabase(env.DATABASE_URL, 1);
  try {
    await runMigrations(connection.db);
    logger.info("migrations done");
    await firstAdminStep({ db: connection.db, logger }, env);
  } finally {
    await connection.close();
  }
}

main().catch((error: unknown) => {
  createLogger({ source: "migrate", level: "error" }).error(
    "migrations failed",
    startupErrorFields(error),
  );
  process.exit(1);
});
