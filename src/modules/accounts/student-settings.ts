import { and, eq } from "drizzle-orm";
import { z } from "zod";

import { themeChoice, type Theme } from "@/components/theme/theme";
import type { Executor } from "@/lib/db";
import { parseStrict } from "@/lib/entry";
import {
  appearanceInput,
  emailsInput,
  goalForm,
  nameForm,
  type Goal,
} from "@/lib/forms/student-settings";
import type { EmailChoices } from "@/modules/mail";

import { users } from "./tables";

/**
 * What a Student keeps on their account from the Settings page (ticket 12; spec, Data: User):
 * the name, the Goal, the theme and animations, and the one optional email. Every call names the
 * Student and reaches only a Student's row, never an Admin's. Input is checked again here with
 * the page's own schemas.
 */

export type StudentProfile = {
  readonly name: string;
  readonly email: string;
  readonly confirmed: boolean;
  readonly joinedAt: Date;
};

export type Appearance = { readonly theme: Theme | null; readonly animations: boolean };

export type EmailChoicesKept = { readonly newTests: boolean };

export type SettingSaved = { readonly ok: true };
export type SettingRefused = { readonly ok: false; readonly reason: "invalid" | "not-found" };

const INVALID = { ok: false, reason: "invalid" } as const;
const NOT_FOUND = { ok: false, reason: "not-found" } as const;

const idSchema = z.uuid();

/** This Student's row, matched by id and the Student role. */
function aStudent(studentId: string): ReturnType<typeof and> {
  return and(eq(users.id, studentId), eq(users.role, "student"));
}

/** Change a Student's own row; "not found" for an Admin or an id that is no one's. */
async function updateStudent(
  db: Executor,
  studentId: string,
  values: Partial<typeof users.$inferInsert>,
): Promise<SettingSaved | SettingRefused> {
  if (!idSchema.safeParse(studentId).success) return NOT_FOUND;
  const changed = await db
    .update(users)
    .set({ ...values, updatedAt: new Date() })
    .where(aStudent(studentId))
    .returning({ id: users.id });
  return changed.length === 1 ? { ok: true } : NOT_FOUND;
}

async function studentRow(
  db: Executor,
  studentId: string,
): Promise<typeof users.$inferSelect | null> {
  if (!idSchema.safeParse(studentId).success) return null;
  const [row] = await db.select().from(users).where(aStudent(studentId));
  return row ?? null;
}

/** Profile (story 16): the name, the email, whether it is confirmed, and when they joined. */
export async function studentProfile(
  db: Executor,
  studentId: string,
): Promise<StudentProfile | null> {
  const row = await studentRow(db, studentId);
  if (row === null) return null;
  return {
    name: row.name,
    email: row.email,
    confirmed: row.emailVerified,
    joinedAt: row.createdAt,
  };
}

/** Change the name (story 16); the email is never changed here. */
export async function renameStudent(
  db: Executor,
  studentId: string,
  input: unknown,
): Promise<{ readonly ok: true; readonly name: string } | SettingRefused> {
  const checked = nameForm.check(input);
  if (!checked.ok) return INVALID;
  const saved = await updateStudent(db, studentId, { name: checked.data.name });
  return saved.ok ? { ok: true, name: checked.data.name } : saved;
}

/** The Goal (story 18), as Settings and Progress show it; null for anyone not a Student. */
export async function studentGoal(db: Executor, studentId: string): Promise<Goal | null> {
  const row = await studentRow(db, studentId);
  if (row === null) return null;
  return { targetBand: row.goalTargetBand, examDate: row.goalExamDate };
}

/** Set the Goal (story 18): a band from the list and an exam date after today, or empty. */
export async function saveGoal(
  db: Executor,
  studentId: string,
  input: unknown,
): Promise<{ readonly ok: true; readonly goal: Goal } | SettingRefused> {
  const checked = goalForm.check(input);
  if (!checked.ok) return INVALID;
  const goal = checked.data;
  const saved = await updateStudent(db, studentId, {
    goalTargetBand: goal.targetBand,
    goalExamDate: goal.examDate,
  });
  return saved.ok ? { ok: true, goal } : saved;
}

/** The theme and animations a Student chose (story 22), applied on every device. */
export async function studentAppearance(
  db: Executor,
  studentId: string,
): Promise<Appearance | null> {
  const row = await studentRow(db, studentId);
  return row === null ? null : { theme: row.theme, animations: row.animations };
}

/** Keep the light or dark choice on the account (story 22; design system 10.18). */
export async function saveTheme(
  db: Executor,
  studentId: string,
  input: unknown,
): Promise<SettingSaved | SettingRefused> {
  const checked = parseStrict(themeChoice, input);
  if (!checked.ok) return INVALID;
  return updateStudent(db, studentId, { theme: checked.data.theme });
}

/** Keep the Animations switch on the account (story 22). */
export async function saveAnimations(
  db: Executor,
  studentId: string,
  input: unknown,
): Promise<SettingSaved | SettingRefused> {
  const checked = parseStrict(appearanceInput, input);
  if (!checked.ok) return INVALID;
  return updateStudent(db, studentId, { animations: checked.data.animations });
}

/** The one optional email's switch (story 23). */
export async function studentEmailChoices(
  db: Executor,
  studentId: string,
): Promise<EmailChoicesKept | null> {
  const row = await studentRow(db, studentId);
  return row === null ? null : { newTests: row.emailNewTests };
}

/** Turn the new Tests email on or off (story 23, decision 112). */
export async function saveEmailChoices(
  db: Executor,
  studentId: string,
  input: unknown,
): Promise<SettingSaved | SettingRefused> {
  const checked = parseStrict(emailsInput, input);
  if (!checked.ok) return INVALID;
  return updateStudent(db, studentId, { emailNewTests: checked.data.newTests });
}

/**
 * The Students' email choices as the Mail module asks for them (spec: Mail honours the
 * Student's email choices): new Tests only to an active Student who turned it on.
 */
export function emailChoicesFrom(db: Executor): EmailChoices {
  return {
    wantsEmail: async (studentId) => {
      const row = await studentRow(db, studentId);
      return row !== null && row.active && row.emailNewTests;
    },
  };
}
