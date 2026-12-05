"use server";

import { revalidatePath } from "next/cache";

import { getDatabase } from "@/lib/db";
import { replyForm, resolveForm, ticketForm } from "@/lib/forms/support";
import { changeTicketStatus, replyToTicket, type ChangeResult } from "@/modules/support";

import { defineAdminAction } from "../../../_server/admin";

/**
 * The Support page's actions (ticket 42; stories 255 and 256; decisions 129 and 132): reply, mark
 * in progress, resolve with a note, reopen. Each is an admin action (same origin, strict schema,
 * the admin guard) and asks the Support module, which checks the status rules under a row lock,
 * keeps it as a Ticket message with which Admin and when, and tells the Student signed "Solvix
 * Support". The log says how it ended, never the reply, the note or a name.
 */

function done(result: ChangeResult): ChangeResult {
  if (result.ok) revalidatePath("/admin", "layout");
  return result;
}

const outcome = (result: ChangeResult) => ({ outcome: result.ok ? "done" : result.reason });

export const replyToTicketAction = defineAdminAction(
  replyForm,
  async (entry, { admin, logger }) => {
    const actor = { id: admin.id, role: "admin" } as const;
    const result = await replyToTicket(getDatabase(), actor, entry, new Date());
    logger.info("support ticket replied", outcome(result));
    return done(result);
  },
);

export const markTicketInProgressAction = defineAdminAction(
  ticketForm,
  async ({ ticketId }, { admin, logger }) => {
    const actor = { id: admin.id, role: "admin" } as const;
    const change = { ticketId, change: { to: "in-progress" } } as const;
    const result = await changeTicketStatus(getDatabase(), actor, change, new Date());
    logger.info("support ticket marked in progress", outcome(result));
    return done(result);
  },
);

export const resolveTicketAction = defineAdminAction(
  resolveForm,
  async ({ ticketId, note }, { admin, logger }) => {
    const actor = { id: admin.id, role: "admin" } as const;
    const change = { ticketId, change: { to: "resolved", note } } as const;
    const result = await changeTicketStatus(getDatabase(), actor, change, new Date());
    logger.info("support ticket resolved", outcome(result));
    return done(result);
  },
);

export const reopenTicketAction = defineAdminAction(
  ticketForm,
  async ({ ticketId }, { admin, logger }) => {
    const actor = { id: admin.id, role: "admin" } as const;
    const change = { ticketId, change: { to: "open" } } as const;
    const result = await changeTicketStatus(getDatabase(), actor, change, new Date());
    logger.info("support ticket reopened", outcome(result));
    return done(result);
  },
);
