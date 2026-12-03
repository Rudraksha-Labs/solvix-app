"use server";

import { emptyForm } from "@/lib/forms/accounts";
import { partnerCodeEntry } from "@/lib/forms/consultancies";
import { getDatabase } from "@/lib/db";
import { recordPartnerCodeAsked } from "@/modules/accounts";
import { askForLink, type AskForLinkResult } from "@/modules/consultancies";

import { partnerCodeDeps, requestAddress } from "../../_server/consultancies";
import { defineStudentAction } from "../../_server/student";

/**
 * The Partner Code's actions (ticket 13; stories 3 and 4), from the pop-up and from Settings.
 * Each is a Student action (same origin, a strict schema, a logged-in Student) for the Student's
 * own account only: no id is ever sent. A visitor or an Admin gets "not found". The log line
 * says what happened, never the code typed.
 */

const REFUSED = { ok: false, reason: "not-found" } as const;

/**
 * Enter a Partner Code: checked at once; a code that exists leaves the link waiting. Nothing is
 * revalidated here, so the pop-up stays to say the code was accepted; Settings refreshes itself.
 */
export const sendMyPartnerCode = defineStudentAction<
  typeof partnerCodeEntry.schema,
  AskForLinkResult | typeof REFUSED
>(partnerCodeEntry.schema, REFUSED, async (input, { student, logger }) => {
  const trier = { address: await requestAddress() };
  const result = await askForLink(partnerCodeDeps(), student.id, input, trier);
  logger.info("partner code entered", { outcome: result.ok ? "waiting" : result.reason });
  return result;
});

/** Record that the pop-up was shown, so it never comes again (decision 120). */
export const partnerCodeAskShown = defineStudentAction(
  emptyForm.schema,
  REFUSED,
  async (_input, { student, logger }) => {
    const recorded = await recordPartnerCodeAsked(getDatabase(), student.id);
    logger.info("partner code pop-up shown", { recorded });
    return recorded ? ({ ok: true } as const) : REFUSED;
  },
);
