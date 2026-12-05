"use server";

import { revalidatePath } from "next/cache";

import { approveRequestForm, rejectRequestForm } from "@/lib/forms/premium";
import { approveRequest, rejectRequest } from "@/modules/premium";

import { defineAdminAction } from "../../../_server/admin";
import { decideDeps } from "../../../_server/premium";

/**
 * The Premium Requests page's actions (ticket 38; stories 203 to 207). Each is an admin action
 * (same origin, strict schema, the admin guard) and asks the Premium module, which decides the
 * request in one transaction with its Admin action line, the Premium Period and the Student's
 * notification, then emails the Student. The log says the outcome, never a reason or a name.
 */

function done(ok: boolean): void {
  if (ok) revalidatePath("/admin", "layout");
}

export const approveRequestAction = defineAdminAction(
  approveRequestForm,
  async (entry, { admin, logger, correlationId }) => {
    const result = await approveRequest(decideDeps(), {
      ...entry,
      adminId: admin.id,
      at: new Date(),
      correlationId,
    });
    logger.info("premium request approved", { outcome: result.ok ? result.kind : result.reason });
    done(result.ok);
    return result;
  },
);

export const rejectRequestAction = defineAdminAction(
  rejectRequestForm,
  async (entry, { admin, logger, correlationId }) => {
    const result = await rejectRequest(decideDeps(), {
      ...entry,
      adminId: admin.id,
      at: new Date(),
      correlationId,
    });
    logger.info("premium request rejected", { outcome: result.ok ? "rejected" : result.reason });
    done(result.ok);
    return result;
  },
);
