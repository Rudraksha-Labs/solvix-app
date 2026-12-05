import { z } from "zod";

import { defineForm } from "@/lib/entry";

import { PERIOD_MONTHS } from "./settings";

/**
 * The Premium Request (ticket 37; stories 151 to 157 and 164; ADR 0007): what the Student's
 * Premium Request page sends, and the address of the page with a Tier or the upgrade chosen.
 * The Student sends only their choice, the proof they uploaded and a note: the kind of request
 * and the amount are decided on the server from Entitlements (ADR 0003). Safe to import in the
 * browser.
 */

/** The kinds of Premium Request (spec, Data): a new one, a renewal and an upgrade. */
export const REQUEST_KINDS = ["new", "renewal", "upgrade"] as const;
export type RequestKind = (typeof REQUEST_KINDS)[number];

/** A request's states (spec, Data). */
export const REQUEST_STATES = ["waiting", "approved", "rejected", "cancelled"] as const;
export type RequestState = (typeof REQUEST_STATES)[number];

/** What the Student chooses: a paid Tier by its rank (DS-9: never its name), or the upgrade. */
export const REQUEST_CHOICES = ["1", "2", "upgrade"] as const;
export type RequestChoice = (typeof REQUEST_CHOICES)[number];

export const REQUEST_NOTE_MAX = 500;

/** The Tiers page and the Premium Request page (decision 64). */
export const TIERS_PATH = "/tiers";
export const REQUEST_PATH = "/tiers/request";
/** Where the browser sends the proof's bytes; the server checks them and keeps them privately. */
export const PROOF_UPLOAD_PATH = "/api/uploads/proofs";

/** The proof of payment (story 155): a picture or a PDF, at most 5 MB (Files checks again). */
export const PROOF_ACCEPT = "image/png,image/jpeg,image/webp,application/pdf";
export const PROOF_HINT = "A picture or a PDF of your payment, at most 5 MB.";

/** Plain text on one or more lines, with no control characters but new lines and tabs. */
const PLAIN_LINES = /^(?:[^\p{Cc}]|[\n\r\t])*$/u;

/** What the Premium Request page sends (story 155): the choice, the proof and the note. */
export const premiumRequestEntry = z.strictObject({
  choice: z.enum(REQUEST_CHOICES, "Choose the Tier you paid for."),
  proofId: z.uuid("Attach the picture or PDF of your payment first."),
  note: z
    .string("Write the note as text, or leave it empty.")
    .trim()
    .max(REQUEST_NOTE_MAX, `Use at most ${String(REQUEST_NOTE_MAX)} characters.`)
    .regex(PLAIN_LINES, "Use plain text."),
});

export type PremiumRequestEntry = z.output<typeof premiumRequestEntry>;

/** Cancelling a waiting request (story 157). */
export const cancelRequestEntry = z.strictObject({ requestId: z.uuid() });

/**
 * The Premium Request page's address (stories 151, 154 and 156): opened with a paid Tier chosen
 * (`?tier=2`, "Request Max" and "Renew") or for the upgrade (`?kind=upgrade`); nothing else.
 */
export const requestPageQuery = z.strictObject({
  tier: z.enum(["1", "2"]).optional(),
  kind: z.literal("upgrade").optional(),
});

export type RequestPageQuery = z.output<typeof requestPageQuery>;

/** The Premium Request page's address with a choice made. */
export function requestHref(choice: RequestChoice): string {
  return choice === "upgrade" ? `${REQUEST_PATH}?kind=upgrade` : `${REQUEST_PATH}?tier=${choice}`;
}

/**
 * An Admin deciding a request and changing a Student's Premium (ticket 38; stories 185, 186 and
 * 203 to 208). One schema each, used by the page to mark a field at once and by the server, which
 * checks again (ADR 0010).
 */

export const DECISION_REASON_MIN = 5;
export const DECISION_REASON_MAX = 500;

/** Plain words a Student or the record reads: no markup and no control characters but lines. */
function plainWords(missing: string) {
  return z
    .string(missing)
    .trim()
    .min(DECISION_REASON_MIN, missing)
    .max(DECISION_REASON_MAX, `Use at most ${String(DECISION_REASON_MAX)} characters.`)
    .regex(/^[^<>]*$/, "Use words without < or >.")
    .regex(PLAIN_LINES, "Use plain text.");
}

/** A paid Tier by rank, as a form sends it (DS-9: never its name). */
const paidRankField = z
  .enum(["1", "2"], "Choose a Tier.")
  .transform((rank) => (rank === "2" ? 2 : 1));

/** A Premium Period's length in months, one of the lengths Settings offers. */
const monthsField = z
  .string("Choose a length.")
  .refine((value) => PERIOD_MONTHS.some((months) => String(months) === value), "Choose a length.")
  .transform(Number);

/**
 * Approve a waiting request (story 205). The Tier and the length are sent for a new request or a
 * renewal and may differ from what was asked; for an upgrade they are left out, because the
 * server fixes them (the higher Tier, to the current end date).
 */
export const approveRequestForm = defineForm(
  z.strictObject({
    requestId: z.uuid(),
    tierRank: paidRankField.optional(),
    months: monthsField.optional(),
  }),
);

export const REJECT_REASON_MISSING = "Write a reason. The Student reads it.";

/** Reject a waiting request with a reason the Student reads (story 206). */
export const rejectRequestForm = defineForm(
  z.strictObject({ requestId: z.uuid(), reason: plainWords(REJECT_REASON_MISSING) }),
);

export const NOTE_MISSING = "Write a note. It is kept with the Premium Period.";
export const REASON_MISSING = "Write a reason first.";

/** Turn Premium on for a Student directly, with a note saying why (story 185). */
export const turnPremiumOnForm = defineForm(
  z.strictObject({
    studentId: z.uuid(),
    tierRank: paidRankField,
    months: monthsField,
    note: plainWords(NOTE_MISSING),
  }),
);

/** End a Student's Premium today, with a reason (story 186). */
export const endPremiumForm = defineForm(
  z.strictObject({ studentId: z.uuid(), reason: plainWords(REASON_MISSING) }),
);

/** A day as a date field gives it: "2027-02-10". */
const dayField = z.iso.date("Choose a date.");

/** Change the end date of a Student's Premium, with a reason (story 186). */
export const changePremiumEndForm = defineForm(
  z.strictObject({ studentId: z.uuid(), endsOn: dayField, reason: plainWords(REASON_MISSING) }),
);
