import { and, eq, inArray, isNull } from "drizzle-orm";
import { z } from "zod";

import type { Executor } from "@/lib/db";

import { users } from "./tables";

/**
 * Whether the Partner Code pop-up has been shown (story 3, decision 120): it is asked once, on
 * a new Student's first arrival in the app, and recorded on the account when shown, so it never
 * comes again whether the Student adds a code, skips, closes it or presses Escape.
 */

const idSchema = z.uuid();

function aStudent(studentId: string): ReturnType<typeof and> {
  return and(eq(users.id, studentId), eq(users.role, "student"));
}

/** True for a Student who has never been shown the pop-up. */
export async function partnerCodeAskDue(db: Executor, studentId: string): Promise<boolean> {
  if (!idSchema.safeParse(studentId).success) return false;
  const [row] = await db
    .select({ id: users.id })
    .from(users)
    .where(and(aStudent(studentId), isNull(users.partnerCodeAskedAt)));
  return row !== undefined;
}

/** Record that the pop-up was shown; the first time is kept. False for anyone not a Student. */
export async function recordPartnerCodeAsked(
  db: Executor,
  studentId: string,
  at: Date = new Date(),
): Promise<boolean> {
  if (!idSchema.safeParse(studentId).success) return false;
  await db
    .update(users)
    .set({ partnerCodeAskedAt: at })
    .where(and(aStudent(studentId), isNull(users.partnerCodeAskedAt)));
  const [row] = await db.select({ id: users.id }).from(users).where(aStudent(studentId));
  return row !== undefined;
}

export type StudentSummary = {
  readonly id: string;
  readonly name: string;
  readonly email: string;
  readonly joinedAt: Date;
};

/** These Students' names, emails and joined dates (a Consultancy's page); Admins are left out. */
export async function studentsByIds(
  db: Executor,
  ids: readonly string[],
): Promise<readonly StudentSummary[]> {
  const valid = ids.filter((id) => idSchema.safeParse(id).success);
  if (valid.length === 0) return [];
  const rows = await db
    .select({ id: users.id, name: users.name, email: users.email, joinedAt: users.createdAt })
    .from(users)
    .where(and(inArray(users.id, valid), eq(users.role, "student")));
  return rows;
}
