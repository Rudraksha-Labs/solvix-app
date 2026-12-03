import { and, eq } from "drizzle-orm";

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
