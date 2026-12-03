import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";

import type { Executor } from "@/lib/db";

import { users } from "./tables";

/**
 * Every active Student's id, for news told to all of them (the month's "started again", new
 * Tests). Admins are never included.
 */
export async function allStudentIds(db: Executor): Promise<readonly string[]> {
  const rows = await db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.role, "student"), eq(users.active, true)));
  return rows.map((row) => row.id);
}

const idSchema = z.uuid();

/** These Admins' names by id (who decided a Consultancy Link, story 202); Students are left out. */
export async function adminNamesByIds(
  db: Executor,
  ids: readonly string[],
): Promise<ReadonlyMap<string, string>> {
  const valid = ids.filter((id) => idSchema.safeParse(id).success);
  if (valid.length === 0) return new Map();
  const rows = await db
    .select({ id: users.id, name: users.name })
    .from(users)
    .where(and(inArray(users.id, valid), eq(users.role, "admin")));
  return new Map(rows.map((row) => [row.id, row.name]));
}
