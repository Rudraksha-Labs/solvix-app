"use server";

import { revalidatePath } from "next/cache";

import { getDatabase } from "@/lib/db";
import { changeBandForm, markingIdForm } from "@/lib/forms/marking";
import { changeBand, keepBand, runAgain } from "@/modules/marking";

import { defineAdminAction } from "../../../_server/admin";
import { queueMarkingAgain } from "../../../_server/marking";

/**
 * The AI Marking page's actions (ticket 32; stories 249, 250 and 252). Each is an admin action
 * (same origin, strict schema, the admin guard) and asks the Marking module, which writes the
 * change with its Admin action line (and, for a band change, the Student's notification) in one
 * transaction. The log says the outcome only, never a reason, a band, a name or an answer.
 */

function done(ok: boolean): void {
  if (ok) revalidatePath("/admin", "layout");
}

export const runAgainAction = defineAdminAction(
  markingIdForm,
  async ({ markingId }, { admin, logger, correlationId }) => {
    const result = await runAgain(getDatabase(), { markingId, adminId: admin.id, at: new Date() });
    if (result.ok) await queueMarkingAgain(markingId, correlationId);
    logger.info("marking run again", { outcome: result.ok ? "queued" : result.reason });
    done(result.ok);
    return result;
  },
);

export const keepBandAction = defineAdminAction(
  markingIdForm,
  async ({ markingId }, { admin, logger }) => {
    const result = await keepBand(getDatabase(), { markingId, adminId: admin.id, at: new Date() });
    logger.info("flagged marking kept", { outcome: result.ok ? "kept" : result.reason });
    done(result.ok);
    return result;
  },
);

export const changeBandAction = defineAdminAction(
  changeBandForm,
  async ({ markingId, band, reason }, { admin, logger }) => {
    const act = { markingId, adminId: admin.id, at: new Date() };
    const result = await changeBand(getDatabase(), { ...act, band, reason });
    logger.info("flagged marking band changed", { outcome: result.ok ? "changed" : result.reason });
    done(result.ok);
    return result;
  },
);
