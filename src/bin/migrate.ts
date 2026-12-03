// The migrate step (TRD, Deployment): `node dist/migrate.cjs` runs every migration not yet run,
// then seeds each Setting's starting value once (TRD 5.3), then creates the first Admin from the
// deploy values when no account has that email (story 173), then makes the file store's bucket
// when it is missing (ticket 16), then exits. compose.yaml runs it
// before the application and the worker start. A problem with the Settings, the first Admin or the file
// store is logged and never stops the deploy.
import { connectDatabase, runMigrations } from "@/lib/db";
import { getEnv } from "@/lib/env";
import { createLogger, startupErrorFields } from "@/lib/logger";
import { storageConfigFrom } from "@/modules/files";

import { firstAdminStep } from "./first-admin-step";
import { settingsStep } from "./settings-step";
import { storageStep } from "./storage-step";

async function main(): Promise<void> {
  const env = getEnv();
  const logger = createLogger({ source: "migrate", level: env.LOG_LEVEL });
  const connection = connectDatabase(env.DATABASE_URL, 1);
  try {
    await runMigrations(connection.db);
    logger.info("migrations done");
    await settingsStep({ db: connection.db, logger });
    await firstAdminStep({ db: connection.db, logger }, env);
  } finally {
    await connection.close();
  }
  await storageStep({ config: storageConfigFrom(env), logger });
}

main().catch((error: unknown) => {
  createLogger({ source: "migrate", level: "error" }).error(
    "migrations failed",
    startupErrorFields(error),
  );
  process.exit(1);
});
