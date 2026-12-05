"use server";

import { revalidatePath } from "next/cache";

import { openTicketEntry, TICKETS_PATH } from "@/lib/forms/support";
import { openTicket, type OpenTicketResult } from "@/modules/support";

import { requestAddress } from "../../_server/consultancies";
import { defineStudentAction } from "../../_server/student";
import { supportDeps } from "../../_server/support";

/**
 * "Report a problem" (ticket 41; stories 166 to 168): a Student action (same origin, a strict
 * schema, a logged-in Student) that opens a support ticket for this Student only. The context's
 * Test and question are kept only when they are the Student's own. The log line says how it
 * ended and the ticket's number, never what the Student wrote.
 */

const REFUSED = { ok: false, reason: "invalid" } as const satisfies OpenTicketResult;

export const openMyTicket = defineStudentAction(
  openTicketEntry,
  REFUSED,
  async (input, { student, logger }): Promise<OpenTicketResult> => {
    const opened = await openTicket(supportDeps(), {
      studentId: student.id,
      entry: input,
      address: await requestAddress(),
      at: new Date(),
    });
    logger.info(
      "support ticket opened",
      opened.ok ? { ok: true, number: opened.number } : { ok: false, reason: opened.reason },
    );
    if (opened.ok) revalidatePath(TICKETS_PATH, "layout");
    return opened;
  },
);
