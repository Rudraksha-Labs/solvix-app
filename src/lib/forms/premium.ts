import { z } from "zod";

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
