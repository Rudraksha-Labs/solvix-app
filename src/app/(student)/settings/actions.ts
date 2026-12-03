"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { emptyForm } from "@/lib/forms/accounts";
import {
  appearanceInput,
  emailsInput,
  nameForm,
  passwordForm,
  SETTINGS_PATH,
} from "@/lib/forms/student-settings";
import { getDatabase } from "@/lib/db";
import {
  renameStudent,
  saveAnimations,
  saveEmailChoices,
  saveGoal,
  type ChangePasswordResult,
  type LogOutOthersResult,
} from "@/modules/accounts";

import { accounts, browserContext } from "../../_server/accounts";
import { defineStudentAction } from "../../_server/student";

/**
 * The Student's Settings actions (ticket 12; stories 16 to 18, 22 and 23). Each is a Student
 * action (same origin, a strict schema, a logged-in Student) and changes only the Student's own
 * account: no id is ever sent. A visitor or an Admin gets "not found". Accounts checks each value
 * again. The log line says what happened and how it ended, never what was typed.
 */

const REFUSED = { ok: false, reason: "not-found" } as const;
type Refused = typeof REFUSED;

/** The Goal as sent: two short texts; Accounts decides whether they may be kept. */
const goalEntry = z.strictObject({
  targetBand: z.string().max(3),
  examDate: z.string().max(10),
});

export const saveMyName = defineStudentAction(
  nameForm.schema,
  REFUSED,
  async (input, { student, logger }) => {
    const saved = await renameStudent(getDatabase(), student.id, input);
    logger.info("name changed", { ok: saved.ok });
    if (saved.ok) revalidatePath("/", "layout");
    return saved;
  },
);

export const saveMyGoal = defineStudentAction(
  goalEntry,
  REFUSED,
  async (input, { student, logger }) => {
    const saved = await saveGoal(getDatabase(), student.id, input);
    logger.info("goal saved", { ok: saved.ok });
    return saved;
  },
);

export const saveMyAnimations = defineStudentAction(
  appearanceInput,
  REFUSED,
  async (input, { student, logger }) => {
    const saved = await saveAnimations(getDatabase(), student.id, input);
    logger.info("animations saved", { ok: saved.ok, animations: input.animations });
    return saved;
  },
);

export const saveMyEmails = defineStudentAction(
  emailsInput,
  REFUSED,
  async (input, { student, logger }) => {
    const saved = await saveEmailChoices(getDatabase(), student.id, input);
    logger.info("email choices saved", { ok: saved.ok, newTests: input.newTests });
    return saved;
  },
);

export const changeMyPassword = defineStudentAction<
  typeof passwordForm.schema,
  ChangePasswordResult | Refused
>(passwordForm.schema, REFUSED, async (input, { correlationId, logger }) => {
  const changed = await accounts().changePassword(input, await browserContext(correlationId));
  logger.info("password changed", { outcome: changed.ok ? "changed" : changed.reason });
  if (changed.ok) revalidatePath(`${SETTINGS_PATH}/password`);
  return changed;
});

export const logOutMyOtherDevices = defineStudentAction<
  typeof emptyForm.schema,
  LogOutOthersResult | Refused
>(emptyForm.schema, REFUSED, async (_input, { correlationId, logger }) => {
  const ended = await accounts().logOutOtherDevices(await browserContext(correlationId));
  logger.info("other devices logged out", ended.ok ? { count: ended.loggedOut } : {});
  if (ended.ok) revalidatePath(`${SETTINGS_PATH}/password`);
  return ended;
});
