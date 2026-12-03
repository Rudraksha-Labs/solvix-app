"use server";

import { revalidatePath } from "next/cache";

import { adminIdForm, inviteForm, inviteIdForm } from "@/lib/forms/admins";

import { defineAdminAction } from "../../../_server/admin";
import { accounts, browserContext } from "../../../_server/accounts";

/**
 * The Admins page's actions (stories 176 and 177). Each is an admin action (same origin, strict
 * schema, the admin guard), asks Accounts, which checks again and writes the Admin action record,
 * and logs its outcome with the correlation id, never an email or a code.
 */

const PAGE = "/admin/admins";

function done(ok: boolean): void {
  if (ok) revalidatePath(PAGE);
}

export const inviteAdmin = defineAdminAction(
  inviteForm,
  async (input, { admin, correlationId, logger }) => {
    const result = await accounts().inviteAdmin(admin, input, await browserContext(correlationId));
    logger.info("admin invite", { outcome: result.ok ? "sent" : result.reason });
    done(result.ok);
    return result;
  },
);

export const sendInviteAgain = defineAdminAction(
  inviteIdForm,
  async (input, { admin, correlationId, logger }) => {
    const context = await browserContext(correlationId);
    const result = await accounts().sendInviteAgain(admin, input, context);
    logger.info("admin invite sent again", { outcome: result.ok ? "sent" : result.reason });
    done(result.ok);
    return result;
  },
);

export const cancelInvite = defineAdminAction(
  inviteIdForm,
  async (input, { admin, correlationId, logger }) => {
    const result = await accounts().cancelInvite(admin, input, await browserContext(correlationId));
    logger.info("admin invite cancelled", { outcome: result.ok ? "cancelled" : result.reason });
    done(result.ok);
    return result;
  },
);

export const deactivateAdmin = defineAdminAction(
  adminIdForm,
  async (input, { admin, correlationId, logger }) => {
    const context = await browserContext(correlationId);
    const result = await accounts().deactivateAdmin(admin, input, context);
    logger.info("admin deactivated", { outcome: result.ok ? "deactivated" : result.reason });
    done(result.ok);
    return result;
  },
);

export const reactivateAdmin = defineAdminAction(
  adminIdForm,
  async (input, { admin, correlationId, logger }) => {
    const context = await browserContext(correlationId);
    const result = await accounts().reactivateAdmin(admin, input, context);
    logger.info("admin reactivated", { outcome: result.ok ? "reactivated" : result.reason });
    done(result.ok);
    return result;
  },
);
