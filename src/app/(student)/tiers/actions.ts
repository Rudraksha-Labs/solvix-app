"use server";

import { revalidatePath } from "next/cache";

import { getDatabase } from "@/lib/db";
import { cancelRequestEntry, premiumRequestEntry, TIERS_PATH } from "@/lib/forms/premium";
import {
  cancelPremiumRequest,
  sendPremiumRequest,
  type SendRequestResult,
} from "@/modules/premium";

import { requestAddress } from "../../_server/consultancies";
import { sendRequestDeps } from "../../_server/premium";
import { defineStudentAction } from "../../_server/student";

/**
 * The Premium Request's actions (ticket 37; stories 155 to 157). Each is a Student action (same
 * origin, a strict schema, a logged-in Student) on the Student's own request only. The browser
 * sends the choice, the proof's id and a note; the kind and the amount are decided on the server
 * (ADR 0003). The log line says how it ended, never the note or the proof.
 */

const REFUSED = { ok: false, reason: "invalid" } as const satisfies SendRequestResult;
const NOT_FOUND = { ok: false, reason: "not-found" } as const;

export const sendMyPremiumRequest = defineStudentAction(
  premiumRequestEntry,
  REFUSED,
  async (input, { student, logger, correlationId }): Promise<SendRequestResult> => {
    const sent = await sendPremiumRequest(sendRequestDeps(), {
      studentId: student.id,
      entry: input,
      address: await requestAddress(),
      at: new Date(),
      correlationId,
    });
    logger.info(
      "premium request sent",
      sent.ok ? { ok: true } : { ok: false, reason: sent.reason },
    );
    if (sent.ok) revalidatePath(TIERS_PATH, "layout");
    return sent;
  },
);

export const cancelMyPremiumRequest = defineStudentAction(
  cancelRequestEntry,
  NOT_FOUND,
  async (input, { student, logger }) => {
    const cancelled = await cancelPremiumRequest(getDatabase(), student.id, input, new Date());
    logger.info("premium request cancelled", { ok: cancelled.ok });
    if (cancelled.ok) revalidatePath(TIERS_PATH, "layout");
    return cancelled;
  },
);
