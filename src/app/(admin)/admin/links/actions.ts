"use server";

import { revalidatePath } from "next/cache";

import { getDatabase } from "@/lib/db";
import { approveLinkForm, rejectLinkForm } from "@/lib/forms/consultancies";
import { approveLink, rejectLink } from "@/modules/consultancies";

import { defineAdminAction } from "../../../_server/admin";

/**
 * The Consultancy links page's actions (ticket 15; stories 199 to 202). Each is an admin action
 * (same origin, strict schema, the admin guard) and asks the Consultancies module, which decides
 * the link in one transaction with its Admin action line, the Trial and the Student's
 * notification. The log says the outcome, never a reason, a name or an email.
 */

function done(ok: boolean): void {
  if (!ok) return;
  revalidatePath("/admin", "layout");
}

export const approveLinkAction = defineAdminAction(
  approveLinkForm,
  async ({ linkId }, { admin, logger }) => {
    const result = await approveLink(getDatabase(), { linkId, adminId: admin.id, at: new Date() });
    const outcome = result.ok
      ? result.trial === null
        ? `no trial: ${result.noTrial ?? ""}`
        : "trial"
      : result.reason;
    logger.info("consultancy link approved", { outcome });
    done(result.ok);
    return result;
  },
);

export const rejectLinkAction = defineAdminAction(
  rejectLinkForm,
  async ({ linkId, reason }, { admin, logger }) => {
    const result = await rejectLink(getDatabase(), {
      linkId,
      reason,
      adminId: admin.id,
      at: new Date(),
    });
    logger.info("consultancy link rejected", { outcome: result.ok ? "rejected" : result.reason });
    done(result.ok);
    return result;
  },
);
