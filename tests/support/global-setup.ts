import { Client } from "pg";

import { ADMIN_URL } from "./postgres";

/** The file store the tests use: MinIO from compose.yaml, at the address vitest.config.mts sets. */
const STORAGE_HEALTH_URL = "http://localhost:9100/minio/health/live";

async function postgresReachable(): Promise<void> {
  const client = new Client({ connectionString: ADMIN_URL, connectionTimeoutMillis: 3000 });
  try {
    await client.connect();
    await client.end();
  } catch {
    const where = new URL(ADMIN_URL).host;
    throw new Error(
      `PostgreSQL is not reachable at ${where}. Start it: docker compose up -d postgres`,
    );
  }
}

async function storageReachable(): Promise<void> {
  const response = await fetch(STORAGE_HEALTH_URL, { signal: AbortSignal.timeout(3000) }).catch(
    () => null,
  );
  if (response?.ok !== true)
    throw new Error(
      "MinIO is not reachable at localhost:9100. Start it: docker compose up -d minio",
    );
}

/** Fails the run at once, with what to do, when PostgreSQL or the file store is not running. */
export default async function setup(): Promise<void> {
  await postgresReachable();
  await storageReachable();
}
