/**
 * Where the tests find PostgreSQL: the compose service by default (port 5433 on this machine),
 * or TEST_DATABASE_URL, a connection to its maintenance database. Each test file makes its own
 * database there (database.ts) and drops it when done.
 */
export const ADMIN_URL =
  process.env["TEST_DATABASE_URL"] ?? "postgres://solvix:solvix@localhost:5433/postgres";

/** The address of another database on the same server. */
export function databaseUrl(name: string): string {
  const url = new URL(ADMIN_URL);
  url.pathname = `/${name}`;
  return url.toString();
}
