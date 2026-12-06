// The demo seed (ticket 45): `pnpm seed` on this machine, after `pnpm db:migrate`, fills the
// local database with a believable demo (see seed/index.ts). It refuses any site that is not on
// this machine. The Admin is the first Admin from the deploy values; every demo Student logs in
// with SEED_STUDENT_PASSWORD. Start the worker too, so the demo's Writing Marking is marked.
import { z } from "zod";

import { connectDatabase } from "@/lib/db";
import { getEnv, type Env } from "@/lib/env";
import { startQueue } from "@/lib/jobs";
import { createLogger, startupErrorFields } from "@/lib/logger";
import { sealingKey } from "@/lib/security";
import { fileStorage } from "@/modules/files";
import { videoCheck } from "@/modules/question-bank";

import { runSeed, type DemoLogins } from "./seed/index";

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1"]);

/** What the seed needs beyond the site's own values, checked before it starts. */
const seedValues = z.strictObject({
  FIRST_ADMIN_NAME: z.string("Set FIRST_ADMIN_NAME.").min(1, "Set FIRST_ADMIN_NAME."),
  FIRST_ADMIN_EMAIL: z.string("Set FIRST_ADMIN_EMAIL.").min(1, "Set FIRST_ADMIN_EMAIL."),
  FIRST_ADMIN_PASSWORD: z.string("Set FIRST_ADMIN_PASSWORD.").min(1, "Set FIRST_ADMIN_PASSWORD."),
  SEED_STUDENT_PASSWORD: z
    .string("Set SEED_STUDENT_PASSWORD.")
    .min(10, "Set SEED_STUDENT_PASSWORD to 10 characters or more."),
});

function logins(env: Env): DemoLogins {
  const values = seedValues.parse({
    FIRST_ADMIN_NAME: env.FIRST_ADMIN_NAME,
    FIRST_ADMIN_EMAIL: env.FIRST_ADMIN_EMAIL,
    FIRST_ADMIN_PASSWORD: env.FIRST_ADMIN_PASSWORD,
    SEED_STUDENT_PASSWORD: env.SEED_STUDENT_PASSWORD,
  });
  const admin = {
    name: values.FIRST_ADMIN_NAME,
    email: values.FIRST_ADMIN_EMAIL,
    password: values.FIRST_ADMIN_PASSWORD,
  };
  return { admin, studentPassword: values.SEED_STUDENT_PASSWORD };
}

async function main(): Promise<void> {
  const env = getEnv();
  const logger = createLogger({ source: "migrate", level: env.LOG_LEVEL });
  if (!LOCAL_HOSTS.has(new URL(env.APP_URL).hostname))
    throw new Error("The demo seed runs only on this machine.");
  const connection = connectDatabase(env.DATABASE_URL, 2);
  const queue = startQueue({ databaseUrl: env.DATABASE_URL, logger });
  const deps = {
    ...{ db: connection.db, storage: fileStorage(), logger, checkVideo: videoCheck() },
    ...{ sealingKey: sealingKey(env.SETTINGS_ENCRYPTION_KEY), secret: env.SESSION_SECRET },
    ...{ appUrl: env.APP_URL, queue: () => queue, now: () => new Date() },
  };
  try {
    await runSeed(deps, logins(env));
  } finally {
    await (await queue).stop({ graceful: true, wait: true });
    await connection.close();
  }
}

main().catch((error: unknown) => {
  createLogger({ source: "migrate", level: "error" }).error(
    "demo seed failed",
    startupErrorFields(error),
  );
  process.exitCode = 1;
});
