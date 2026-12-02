import path from "node:path";

import { sql } from "drizzle-orm";
import { migrate } from "drizzle-orm/node-postgres/migrator";

import type { Database } from "./client";

/** The migrations made by `pnpm db:generate`; copied into the image beside the server. */
export const MIGRATIONS_FOLDER = path.join(process.cwd(), "drizzle");

export async function runMigrations(
  db: Database,
  folder: string = MIGRATIONS_FOLDER,
): Promise<void> {
  await migrate(db, { migrationsFolder: folder });
}

/** True when the database answers a trivial query. */
export async function databaseAnswers(db: Database): Promise<boolean> {
  try {
    await db.execute(sql`select 1`);
    return true;
  } catch {
    return false;
  }
}
