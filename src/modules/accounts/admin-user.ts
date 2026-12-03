import { hashPassword } from "better-auth/crypto";
import { eq } from "drizzle-orm";
import { z } from "zod";

import { recordAdminAction } from "@/lib/admin-actions";
import type { Database, Executor } from "@/lib/db";
import { emailField, nameField, newPasswordField } from "@/lib/forms/accounts";
import type { Logger } from "@/lib/logger";

import { credentials, users } from "./tables";

/**
 * Making an Admin's account: by the migrate step from the three deploy values (story 173), or
 * when an invited person joins (story 176). Either way the person is confirmed at once, logs in
 * with email and password like everyone, and is never a Student.
 */

export const newAdminSchema = z.strictObject({
  name: nameField,
  email: emailField,
  password: newPasswordField,
});

export type NewAdmin = z.output<typeof newAdminSchema>;

/** The provider Better Auth gives an email-and-password login. */
const PASSWORD_PROVIDER = "credential";

/** Store the Admin and their hashed password; the id of the new account. */
export async function insertAdmin(db: Executor, admin: NewAdmin, now: Date): Promise<string> {
  const [user] = await db
    .insert(users)
    .values({
      name: admin.name,
      email: admin.email,
      emailVerified: true,
      role: "admin",
      active: true,
      createdAt: now,
      updatedAt: now,
    })
    .returning({ id: users.id });
  if (user === undefined) throw new Error("The Admin was not stored.");
  await db.insert(credentials).values({
    accountId: user.id,
    providerId: PASSWORD_PROVIDER,
    userId: user.id,
    password: await hashPassword(admin.password),
    createdAt: now,
    updatedAt: now,
  });
  return user.id;
}

export type FirstAdminDeps = { readonly db: Database; readonly logger: Logger };

/** What the migrate step did about the first Admin. */
export type FirstAdminOutcome = "created" | "exists" | "skipped" | "invalid";

const NO_VALUES = z.strictObject({
  name: z.undefined().optional(),
  email: z.undefined().optional(),
  password: z.undefined().optional(),
});

/**
 * Create the first Admin from the deploy values, only when no account has that email; an
 * existing account (an Admin, or a Student) is never changed. Logs what it did, never the values.
 */
export async function createFirstAdmin(
  deps: FirstAdminDeps,
  values: unknown,
): Promise<FirstAdminOutcome> {
  if (NO_VALUES.safeParse(values).success) {
    deps.logger.warn("first Admin skipped", { reason: "no values given" });
    return "skipped";
  }
  const checked = newAdminSchema.safeParse(values);
  if (!checked.success) {
    deps.logger.warn("first Admin skipped", { reason: "values not valid" });
    return "invalid";
  }
  const outcome = await deps.db.transaction(async (tx) => {
    const [existing] = await tx
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, checked.data.email));
    if (existing !== undefined) return "exists" as const;
    const now = new Date();
    const id = await insertAdmin(tx, checked.data, now);
    const line = { adminId: id, subject: "admin", subjectId: id, at: now } as const;
    await recordAdminAction(tx, { ...line, what: "created on deploy" });
    return "created" as const;
  });
  deps.logger.info("first Admin checked", { outcome });
  return outcome;
}
