import { and, eq } from "drizzle-orm";

import type { Executor } from "@/lib/db";

import type { AccountUser } from "./accounts";
import type { AccountsDeps } from "./auth";
import type { RequestContext } from "./cookies";
import { users } from "./tables";

/**
 * Every Admin call starts here (story 178): the person acting must be an Admin whose account is
 * still active, read again from the database, or the call answers "not found".
 */
export async function actingAdmin(db: Executor, actor: AccountUser): Promise<boolean> {
  if (actor.role !== "admin") return false;
  const where = and(eq(users.id, actor.id), eq(users.role, "admin"), eq(users.active, true));
  const [row] = await db.select({ id: users.id }).from(users).where(where);
  return row !== undefined;
}

/** An Admin call: the deps, who is acting, what they sent and their request. */
export type AdminCall<R> = (
  deps: AccountsDeps,
  actor: AccountUser,
  input: unknown,
  context: RequestContext,
) => Promise<R>;
