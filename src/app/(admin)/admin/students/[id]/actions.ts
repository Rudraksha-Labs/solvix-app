"use server";

import { revalidatePath } from "next/cache";

import { getDatabase } from "@/lib/db";
import { changePremiumEndForm, endPremiumForm, turnPremiumOnForm } from "@/lib/forms/premium";
import {
  deactivateStudentForm,
  endTrialForm,
  extraMocksForm,
  reactivateStudentForm,
  startTrialForm,
} from "@/lib/forms/students";
import { setStudentActive, studentAccount, studentsByIds } from "@/modules/accounts";
import { studentLink } from "@/modules/consultancies";
import { grantExtraMocks, trialTerms } from "@/modules/entitlements";
import {
  changePremiumEnd,
  endPremiumEarly,
  endTrialEarly,
  startTrialByHand,
  turnPremiumOn,
} from "@/modules/premium";

import { defineAdminAction } from "../../../../_server/admin";
import { premiumAdminDeps } from "../../../../_server/premium";

/**
 * A Student's Premium, changed by an Admin directly (ticket 38; stories 185 and 186): turn it on
 * with a note, end it today, or move its end, each with a reason. Ticket 40 (stories 187 to 189):
 * end a Trial early or start one by hand, give extra mocks, and deactivate or reactivate the
 * account. Each is an admin action (same origin, strict schema, the admin guard); a Student that
 * does not exist is "not found". The log says the outcome, never a note, a reason or a name.
 */

const NOT_FOUND = { ok: false, reason: "not-found" } as const;

async function isStudent(studentId: string): Promise<boolean> {
  return (await studentsByIds(getDatabase(), [studentId])).length > 0;
}

function done(studentId: string, ok: boolean): void {
  if (!ok) return;
  revalidatePath(`/admin/students/${studentId}`);
  revalidatePath("/admin/students");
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

export const endTrialAction = defineAdminAction(endTrialForm, async (entry, { admin, logger }) => {
  if (!(await isStudent(entry.studentId))) return NOT_FOUND;
  const result = await endTrialEarly(premiumAdminDeps(), {
    ...entry,
    adminId: admin.id,
    at: new Date(),
  });
  logger.info("trial ended early", { outcome: result.ok ? "ended" : result.reason });
  done(entry.studentId, result.ok);
  return result;
});

/** Linked to a Consultancy and active: who may be given a Trial by hand (story 187). */
async function trialRefusal(
  studentId: string,
): Promise<"not-found" | "not-linked" | "inactive" | null> {
  const db = getDatabase();
  const [account, link] = await Promise.all([
    studentAccount(db, studentId),
    studentLink(db, studentId),
  ]);
  if (account === null) return "not-found";
  if (link?.state !== "approved") return "not-linked";
  return account.active ? null : "inactive";
}

export const startTrialAction = defineAdminAction(
  startTrialForm,
  async (entry, { admin, logger }) => {
    const refusal = await trialRefusal(entry.studentId);
    if (refusal !== null) {
      logger.info("trial started by hand", { outcome: refusal });
      return refusal === "not-found" ? NOT_FOUND : ({ ok: false, reason: refusal } as const);
    }
    const terms = await trialTerms(getDatabase());
    const result = await startTrialByHand(premiumAdminDeps(), {
      ...entry,
      ...{ tierRank: terms.tierRank, days: terms.days },
      adminId: admin.id,
      at: new Date(),
    });
    logger.info("trial started by hand", { outcome: result.ok ? "started" : result.reason });
    done(entry.studentId, result.ok);
    return result;
  },
);

export const extraMocksAction = defineAdminAction(
  extraMocksForm,
  async (entry, { admin, logger }) => {
    if (!(await isStudent(entry.studentId))) return NOT_FOUND;
    const { studentId, ...input } = entry;
    const result = await grantExtraMocks(getDatabase(), { studentId, admin, input });
    logger.info("extra mocks given", { outcome: result.ok ? "given" : "invalid" });
    done(studentId, result.ok);
    return result.ok ? ({ ok: true, amount: input.amount, kind: input.kind } as const) : result;
  },
);

export const deactivateStudentAction = defineAdminAction(
  deactivateStudentForm,
  async (entry, { admin, logger }) => {
    const result = await setStudentActive(getDatabase(), {
      ...entry,
      ...{ adminId: admin.id, active: false, at: new Date() },
    });
    logger.info("student deactivated", { outcome: result.ok ? "deactivated" : result.reason });
    done(entry.studentId, result.ok);
    return result;
  },
);

export const reactivateStudentAction = defineAdminAction(
  reactivateStudentForm,
  async (entry, { admin, logger }) => {
    const result = await setStudentActive(getDatabase(), {
      ...entry,
      ...{ adminId: admin.id, active: true, reason: null, at: new Date() },
    });
    logger.info("student reactivated", { outcome: result.ok ? "reactivated" : result.reason });
    done(entry.studentId, result.ok);
    return result;
  },
);
