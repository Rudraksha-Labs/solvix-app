"use server";

import { revalidatePath } from "next/cache";

import { getDatabase } from "@/lib/db";
import { replyEntry, ticketEntry, TICKETS_PATH } from "@/lib/forms/support";
import { changeTicketStatus, replyToTicket, type ChangeResult } from "@/modules/support";

import { defineStudentAction } from "../../_server/student";

/**
 * A Student's own ticket (ticket 41; story 170): add a reply while it is not resolved, "This is
 * fixed" (resolving it) and "Reopen". Each is a Student action on the Student's own ticket only;
 * anyone else's is "not found". The log line says how it ended, never the reply.
 */

const NOT_FOUND = { ok: false, reason: "not-found" } as const satisfies ChangeResult;

function changed(result: ChangeResult): ChangeResult {
  if (result.ok) revalidatePath(TICKETS_PATH, "layout");
  return result;
}

export const replyToMyTicket = defineStudentAction(
  replyEntry,
  NOT_FOUND,
  async (input, { student, logger }) => {
    const actor = { id: student.id, role: "student" } as const;
    const result = await replyToTicket(getDatabase(), actor, input, new Date());
    logger.info("support ticket replied", result.ok ? { ok: true } : result);
    return changed(result);
  },
);

export const markMyTicketFixed = defineStudentAction(
  ticketEntry,
  NOT_FOUND,
  async (input, { student, logger }) => {
    const actor = { id: student.id, role: "student" } as const;
    const change = { ticketId: input.ticketId, change: { to: "resolved" } } as const;
    const result = await changeTicketStatus(getDatabase(), actor, change, new Date());
    logger.info("support ticket marked fixed", result.ok ? { ok: true } : result);
    return changed(result);
  },
);

export const reopenMyTicket = defineStudentAction(
  ticketEntry,
  NOT_FOUND,
  async (input, { student, logger }) => {
    const actor = { id: student.id, role: "student" } as const;
    const change = { ticketId: input.ticketId, change: { to: "open" } } as const;
    const result = await changeTicketStatus(getDatabase(), actor, change, new Date());
    logger.info("support ticket reopened", result.ok ? { ok: true } : result);
    return changed(result);
  },
);
