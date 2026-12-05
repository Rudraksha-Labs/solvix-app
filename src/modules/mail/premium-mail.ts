import { z } from "zod";

import { renderLayout, type RenderedMail } from "./layout";

/**
 * The Premium emails (tickets 37 and 38): to every Admin when a Premium Request arrives, and to
 * the Student when theirs is decided. Never the proof, the note, payment details or an Admin's
 * reason.
 */

const ALWAYS_SENT = "You get this email because you have a Solvix account.";
const TO_ADMINS = "You get this email because you are an Admin of Solvix.";

/**
 * A Premium Request arrived (ticket 37; story 208), to every active Admin: its kind, the Tier's
 * name and the amount asked. Never the Student's proof, note or payment details.
 */
export const premiumRequestMessage = z.strictObject({
  template: z.literal("premium-request"),
  data: z.strictObject({
    kind: z.enum(["new", "renewal", "upgrade"]),
    tier: z
      .string()
      .min(1)
      .max(30)
      .regex(/^[^<>\p{Cc}]*$/u),
    amount: z.number().int().min(0).max(1_000_000).nullable(),
  }),
});

const tierWords = z
  .string()
  .min(1)
  .max(30)
  .regex(/^[^<>\p{Cc}]*$/u);

/**
 * A Student's Premium Request was decided (ticket 38; stories 158 and 159): approved, with the
 * Tier and the day the Premium Period ends, or not approved. The Admin's reason is never in the
 * email; the Student reads it on the request page.
 */
export const premiumDecidedMessage = z.strictObject({
  template: z.literal("premium-decided"),
  data: z.discriminatedUnion("decision", [
    z.strictObject({
      decision: z.literal("approved"),
      tier: tierWords,
      endsOn: z
        .string()
        .min(1)
        .max(30)
        .regex(/^[\p{L}\p{N} ]+$/u),
    }),
    z.strictObject({ decision: z.literal("rejected"), tier: tierWords }),
  ]),
});

const REQUEST_KIND_WORDS = {
  new: "a new Premium Request",
  renewal: "a renewal",
  upgrade: "an upgrade",
} as const;

type PremiumRequestData = z.output<typeof premiumRequestMessage>["data"];

function premiumRequestMail(data: PremiumRequestData, appUrl: string): RenderedMail {
  const amount = data.amount === null ? "" : ` for Rs ${data.amount.toLocaleString("en-IN")}`;
  return renderLayout({
    subject: `New Premium Request: ${data.tier}`,
    heading: "A Premium Request is waiting",
    paragraphs: [
      `A Student sent ${REQUEST_KIND_WORDS[data.kind]} for ${data.tier}${amount}, with a proof of payment.`,
      "Check the proof and approve or reject the request, so the Student does not wait long.",
    ],
    action: {
      label: "Open Premium Requests",
      url: new URL("/admin/requests", appUrl).toString(),
    },
    footer: TO_ADMINS,
  });
}

type PremiumDecidedData = z.output<typeof premiumDecidedMessage>["data"];

function premiumDecidedMail(data: PremiumDecidedData, appUrl: string): RenderedMail {
  if (data.decision === "approved")
    return renderLayout({
      subject: "Your Premium Request was approved",
      heading: `${data.tier} is yours`,
      paragraphs: [
        `An Admin checked your payment. You are on ${data.tier} until ${data.endsOn}.`,
        "Module Mocks are open. Every Band Score Solvix gives is an estimate, not an official IELTS score.",
      ],
      action: { label: "Open the Tests", url: new URL("/tests", appUrl).toString() },
      footer: ALWAYS_SENT,
    });
  return renderLayout({
    subject: "Your Premium Request was not approved",
    heading: "Your request was not approved",
    paragraphs: [
      `Your request for ${data.tier} was not approved. The Admin wrote why on your Premium Request page.`,
      "You can put it right and send a new request there.",
    ],
    action: { label: "See why", url: new URL("/tiers/request", appUrl).toString() },
    footer: ALWAYS_SENT,
  });
}

export type PremiumMessage =
  z.output<typeof premiumRequestMessage> | z.output<typeof premiumDecidedMessage>;

export function renderPremiumMail(message: PremiumMessage, appUrl: string): RenderedMail {
  return message.template === "premium-request"
    ? premiumRequestMail(message.data, appUrl)
    : premiumDecidedMail(message.data, appUrl);
}
