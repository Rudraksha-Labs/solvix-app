import { and, count, desc, eq, ilike, or, sql, type SQL } from "drizzle-orm";
import { z } from "zod";

import { recordAdminAction } from "@/lib/admin-actions";
import type { Database, Executor } from "@/lib/db";

import { sessions, users } from "./tables";

/**
 * The Admin's Students pages (ticket 40; stories 182 to 184 and 189): every Student found by
 * name or email, newest first, a page at a time; the filters other modules decide (the Tier from
 * Premium, the Consultancy from Consultancies) arrive as ids to keep to or to leave out, so each
 * module reads only its own tables. One Student's account; and deactivating or reactivating it,
 * which ends every session at once and is recorded with the reason.
 */

const idSchema = z.uuid();

export type StudentListRow = {
  readonly id: string;
  readonly name: string;
  readonly email: string;
  readonly joinedAt: Date;
  readonly active: boolean;
};

export type FindStudentsInput = {
  /** Part of the name or the email; empty for everyone. */
  readonly query: string;
  /** Only these Students (a filter), or null for no such limit. */
  readonly include: readonly string[] | null;
  /** Never these Students (a filter), or null. */
  readonly exclude: readonly string[] | null;
  readonly offset: number;
  readonly limit: number;
};

export type FoundStudents = { readonly total: number; readonly rows: readonly StudentListRow[] };

const ROW = {
  id: users.id,
  name: users.name,
  email: users.email,
  joinedAt: users.createdAt,
  active: users.active,
};

/** The ids as one array parameter, so a long list never runs past the parameter limit. */
function idArray(ids: readonly string[]): SQL {
  const valid = ids.filter((id) => idSchema.safeParse(id).success);
  return sql`${users.id} = any(${sql.param(valid)}::uuid[])`;
}

/** Typed text matched as letters: %, _ and \ lose their meaning in LIKE. */
function containing(query: string): SQL | undefined {
  const text = query.trim();
  if (text === "") return undefined;
  const pattern = `%${text.replace(/[\\%_]/g, (letter) => `\\${letter}`)}%`;
  return or(ilike(users.name, pattern), ilike(users.email, pattern));
}

function matching(input: FindStudentsInput): SQL | undefined {
  return and(
    eq(users.role, "student"),
    containing(input.query),
    input.include === null ? undefined : idArray(input.include),
    input.exclude === null ? undefined : sql`not (${idArray(input.exclude)})`,
  );
}

export async function findStudents(db: Executor, input: FindStudentsInput): Promise<FoundStudents> {
  if (input.include?.length === 0) return { total: 0, rows: [] };
  const where = matching(input);
  const [counted, rows] = await Promise.all([
    db.select({ total: count() }).from(users).where(where),
    db
      .select(ROW)
      .from(users)
      .where(where)
      .orderBy(desc(users.createdAt), desc(users.id))
      .offset(Math.max(0, input.offset))
      .limit(Math.max(0, input.limit)),
  ]);
  return { total: counted[0]?.total ?? 0, rows };
}

export type StudentAccount = StudentListRow & { readonly confirmed: boolean };

function aStudent(studentId: string): SQL | undefined {
  return and(eq(users.id, studentId), eq(users.role, "student"));
}

/** One Student's account for the Admin's page, or null for anyone who is not a Student. */
export async function studentAccount(
  db: Executor,
  studentId: string,
): Promise<StudentAccount | null> {
  if (!idSchema.safeParse(studentId).success) return null;
  const [row] = await db
    .select({ ...ROW, confirmed: users.emailVerified })
    .from(users)
    .where(aStudent(studentId));
  return row ?? null;
}

export type SetActiveInput = {
  readonly adminId: string;
  readonly studentId: string;
  readonly active: boolean;
  /** Why; asked when the account is deactivated. */
  readonly reason: string | null;
  readonly at: Date;
};

export type SetActiveResult =
  | { readonly ok: true; readonly name: string }
  | { readonly ok: false; readonly reason: "not-found" };

/**
 * Deactivate or reactivate a Student's account (story 189): one transaction with its line in
 * the Admin action record; deactivating ends every session, so the Student is logged out at once
 * and cannot log in again (Accounts refuses a session to a switched-off account). Nothing is
 * deleted. An account already in that state is left alone.
 */
export async function setStudentActive(
  db: Database,
  input: SetActiveInput,
): Promise<SetActiveResult> {
  if (!idSchema.safeParse(input.studentId).success) return { ok: false, reason: "not-found" };
  return db.transaction(async (tx): Promise<SetActiveResult> => {
    const [row] = await tx
      .select({ name: users.name, active: users.active })
      .from(users)
      .where(aStudent(input.studentId))
      .for("update");
    if (row === undefined) return { ok: false, reason: "not-found" };
    if (row.active === input.active) return { ok: true, name: row.name };
    await tx
      .update(users)
      .set({ active: input.active, updatedAt: input.at })
      .where(eq(users.id, input.studentId));
    if (!input.active) await tx.delete(sessions).where(eq(sessions.userId, input.studentId));
    await recordAdminAction(tx, {
      adminId: input.adminId,
      subject: "student",
      subjectId: input.studentId,
      what: input.active ? "Reactivated the account" : "Deactivated the account",
      reason: input.reason,
      at: input.at,
    });
    return { ok: true, name: row.name };
  });
}
