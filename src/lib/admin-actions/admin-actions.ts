import { and, asc, desc, eq, inArray, or, type SQL } from "drizzle-orm";
import { z } from "zod";

import type { Database, Executor } from "@/lib/db";

import { adminActions } from "./tables";

/**
 * The Admin action record (spec, Data: Admin action): every change an Admin makes is written
 * here with who, what, to which record, when and why. Modules write to it inside the same
 * transaction as the change, so a change is never kept without its line. Rows are never changed.
 */

/** What kind of record an action was done to (TRD, Data: Admin action). */
export const ADMIN_ACTION_SUBJECTS = [
  "admin",
  "invite",
  "student",
  "consultancy",
  "request",
  "period",
  "trial",
  "link",
  "test",
  "marking",
  "setting",
  "ticket",
] as const;

export type AdminActionSubject = (typeof ADMIN_ACTION_SUBJECTS)[number];

const WHAT_MAX_LENGTH = 200;
const REASON_MAX_LENGTH = 1000;

/** One line of the record, checked before it is written. */
export const adminActionEntry = z.strictObject({
  adminId: z.uuid(),
  subject: z.enum(ADMIN_ACTION_SUBJECTS),
  subjectId: z.uuid().nullable(),
  what: z.string().trim().min(1).max(WHAT_MAX_LENGTH),
  reason: z.string().trim().min(1).max(REASON_MAX_LENGTH).nullable().default(null),
  at: z.date(),
});

export type AdminActionEntry = z.input<typeof adminActionEntry>;

export type AdminAction = {
  readonly adminId: string;
  readonly subject: AdminActionSubject;
  readonly subjectId: string | null;
  readonly what: string;
  readonly reason: string | null;
  readonly at: Date;
};

/** Write one line of the record; refused (thrown) when the entry is not well formed. */
export async function recordAdminAction(db: Executor, entry: AdminActionEntry): Promise<void> {
  await db.insert(adminActions).values(adminActionEntry.parse(entry));
}

const subjectSchema = z.enum(ADMIN_ACTION_SUBJECTS);

function fromRow(row: typeof adminActions.$inferSelect): AdminAction {
  return {
    adminId: row.adminId,
    subject: subjectSchema.parse(row.subject),
    subjectId: row.subjectId,
    what: row.what,
    reason: row.reason,
    at: row.at,
  };
}

/** Every action done to one record, oldest first. */
export async function adminActionsAbout(
  db: Database,
  subject: AdminActionSubject,
  subjectId: string,
): Promise<readonly AdminAction[]> {
  const where = and(eq(adminActions.subject, subject), eq(adminActions.subjectId, subjectId));
  const rows = await db.select().from(adminActions).where(where).orderBy(asc(adminActions.at));
  return rows.map(fromRow);
}

/** Records of one kind, by id: a Student, their links, their requests (ticket 40). */
export type ActionSubjects = Partial<Record<AdminActionSubject, readonly string[]>>;

const idSchema = z.uuid();

function aboutAny(subjects: ActionSubjects): SQL | undefined {
  const parts = Object.entries(subjects).flatMap(([subject, ids]) => {
    const valid = ids.filter((id) => idSchema.safeParse(id).success);
    if (valid.length === 0) return [];
    return [and(eq(adminActions.subject, subject), inArray(adminActions.subjectId, valid))];
  });
  return parts.length === 0 ? undefined : or(...parts);
}

/**
 * Every action done to any of these records, newest first, at most `limit` (a Student's history
 * of actions, ticket 40: the Student, their Consultancy Links and their Premium Requests).
 */
export async function adminActionsAboutAny(
  db: Database,
  subjects: ActionSubjects,
  limit = 100,
): Promise<readonly AdminAction[]> {
  const where = aboutAny(subjects);
  if (where === undefined) return [];
  const rows = await db
    .select()
    .from(adminActions)
    .where(where)
    .orderBy(desc(adminActions.at), desc(adminActions.id))
    .limit(limit);
  return rows.map(fromRow);
}
