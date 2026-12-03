import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

import { getEnv } from "@/lib/env";

/**
 * The PostgreSQL connection (TRD: Drizzle, parameterised queries only). Each module defines and
 * uses its own tables; this is only the connection they share.
 */
export type Database = NodePgDatabase;

/** A transaction on the connection: it reads and writes as the connection does. */
export type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];

/** Where a write can go: the connection itself or a transaction already open on it. */
export type Executor = Database | Transaction;

export type DatabaseConnection = {
  readonly db: Database;
  readonly close: () => Promise<void>;
};

const POOL_SIZE = 10;

export function connectDatabase(url: string, poolSize: number = POOL_SIZE): DatabaseConnection {
  const pool = new Pool({ connectionString: url, max: poolSize });
  return { db: drizzle({ client: pool }), close: () => pool.end() };
}

let shared: DatabaseConnection | undefined;

/** This process's connection, opened from the checked environment on first use. */
export function getDatabase(): Database {
  shared ??= connectDatabase(getEnv().DATABASE_URL);
  return shared.db;
}
