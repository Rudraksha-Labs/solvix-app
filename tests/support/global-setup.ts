import { Client } from "pg";

import { ADMIN_URL } from "./postgres";

/** Fails the run at once, with what to do, when PostgreSQL is not running. */
export default async function setup(): Promise<void> {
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
