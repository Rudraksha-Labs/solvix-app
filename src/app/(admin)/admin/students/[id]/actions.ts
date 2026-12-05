"use server";

import { revalidatePath } from "next/cache";

import { getDatabase } from "@/lib/db";
import { changePremiumEndForm, endPremiumForm, turnPremiumOnForm } from "@/lib/forms/premium";
import { studentsByIds } from "@/modules/accounts";
import { changePremiumEnd, endPremiumEarly, turnPremiumOn } from "@/modules/premium";

import { defineAdminAction } from "../../../../_server/admin";
import { premiumAdminDeps } from "../../../../_server/premium";

/**
 * A Student's Premium, changed by an Admin directly (ticket 38; stories 185 and 186): turn it on
 * with a note, end it today, or move its end, each with a reason. Each is an admin action (same
 * origin, strict schema, the admin guard); a Student that does not exist is "not found". The log
 * says the outcome, never a note, a reason or a name.
 */

const NOT_FOUND = { ok: false, reason: "not-found" } as const;

async function isStudent(studentId: string): Promise<boolean> {
  return (await studentsByIds(getDatabase(), [studentId])).length > 0;
}

function done(studentId: string, ok: boolean): void {
  if (ok) revalidatePath(`/admin/students/${studentId}`);
}

export const turnPremiumOnAction = defineAdminAction(
  turnPremiumOnForm,
  async (entry, { admin, logger }) => {
    if (!(await isStudent(entry.studentId))) return NOT_FOUND;
    const result = await turnPremiumOn(premiumAdminDeps(), {
      ...entry,
      adminId: admin.id,
      at: new Date(),
    });
    logger.info("premium turned on", { outcome: result.ok ? "on" : result.reason });
    done(entry.studentId, result.ok);
    return result;
  },
);

export const endPremiumAction = defineAdminAction(
  endPremiumForm,
  async (entry, { admin, logger }) => {
    if (!(await isStudent(entry.studentId))) return NOT_FOUND;
    const result = await endPremiumEarly(premiumAdminDeps(), {
      ...entry,
      adminId: admin.id,
      at: new Date(),
    });
    logger.info("premium ended early", { outcome: result.ok ? "ended" : result.reason });
    done(entry.studentId, result.ok);
    return result;
  },
);

export const changePremiumEndAction = defineAdminAction(
  changePremiumEndForm,
  async (entry, { admin, logger }) => {
    if (!(await isStudent(entry.studentId))) return NOT_FOUND;
    const result = await changePremiumEnd(premiumAdminDeps(), {
      ...entry,
      adminId: admin.id,
      at: new Date(),
    });
    logger.info("premium end changed", { outcome: result.ok ? "changed" : result.reason });
    done(entry.studentId, result.ok);
    return result;
  },
);
