import { randomBytes } from "node:crypto";

import { Client } from "pg";

import { connectDatabase, runMigrations, type Database } from "@/lib/db";

import { ADMIN_URL, databaseUrl } from "./postgres";

/**
 * A fresh database for one test file (spec, Testing Decisions): made from nothing and migrated
 * before the file's tests, dropped after them, so files never see each other's rows.
 */
export type TestDatabase = { readonly db: Database; readonly url: string };

const SAFE_NAME = /^solvix_test_[0-9a-f]{16}$/;

async function onServer(statement: string): Promise<void> {
  const client = new Client({ connectionString: ADMIN_URL });
  await client.connect();
  try {
    await client.query(statement);
  } finally {
    await client.end();
  }
}

/** Call at the top of a test file; the returned function gives the database inside tests. */
export function freshTestDatabase(): () => TestDatabase {
  const name = `solvix_test_${randomBytes(8).toString("hex")}`;
  if (!SAFE_NAME.test(name)) throw new Error("unexpected test database name");
  let current: (TestDatabase & { close: () => Promise<void> }) | undefined;

  beforeAll(async () => {
    await onServer(`CREATE DATABASE "${name}"`);
    const url = databaseUrl(name);
    const connection = connectDatabase(url, 4);
    await runMigrations(connection.db);
    current = { db: connection.db, url, close: connection.close };
  });

  afterAll(async () => {
    await current?.close();
    await onServer(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
  });

  return () => {
    if (current === undefined) throw new Error("The test database is ready only inside tests.");
    return current;
  };
}
