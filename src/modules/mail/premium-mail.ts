import { z } from "zod";

import { renderLayout, type RenderedMail } from "./layout";

/**
 * The Premium emails (tickets 37, 38 and 39): to every Admin when a Premium Request arrives, to
 * the Student when theirs is decided, and to the Student three days before their Premium Period
 * ends and once it has ended. Never the proof, the note, payment details or an Admin's reason.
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

const dayWords = z
  .string()
  .min(1)
  .max(30)
  .regex(/^[\p{L}\p{N} ]+$/u);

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
      endsOn: dayWords,
    }),
    z.strictObject({ decision: z.literal("rejected"), tier: tierWords }),
  ]),
});

/** A Premium Period ends in three days (ticket 39; story 163): its Tier and its last day. */
export const premiumEndingMessage = z.strictObject({
  template: z.literal("premium-ending"),
  data: z.strictObject({ tier: tierWords, endsOn: dayWords, freeTier: tierWords }),
});

/** A Premium Period has ended (ticket 39; stories 58 and 163): the Student is on the free Tier. */
export const premiumEndedMessage = z.strictObject({
  template: z.literal("premium-ended"),
  data: z.strictObject({ tier: tierWords, freeTier: tierWords }),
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

type PremiumEndingData = z.output<typeof premiumEndingMessage>["data"];

function premiumEndingMail(data: PremiumEndingData, appUrl: string): RenderedMail {
  return renderLayout({
    subject: `Your ${data.tier} Premium Period ends on ${data.endsOn}`,
    heading: "Your Premium Period ends soon",
    paragraphs: [
      `You are on ${data.tier} until ${data.endsOn}. To carry on without a gap, renew on the Tiers page: a renewal starts when this Premium Period ends, so renewing early costs you nothing.`,
      `After that you are on ${data.freeTier}, and every Result you earned stays as it is.`,
    ],
    action: { label: "Renew", url: new URL("/tiers", appUrl).toString() },
    footer: ALWAYS_SENT,
  });
}

type PremiumEndedData = z.output<typeof premiumEndedMessage>["data"];

function premiumEndedMail(data: PremiumEndedData, appUrl: string): RenderedMail {
  return renderLayout({
    subject: `Your ${data.tier} Premium Period has ended`,
    heading: "Your Premium Period has ended",
    paragraphs: [
      `Your ${data.tier} Premium Period has ended. You are on ${data.freeTier} now.`,
      "Every Result you earned stays exactly as it was.",
      `To have ${data.tier} again, send a Premium Request on the Tiers page.`,
    ],
    action: { label: "See the Tiers", url: new URL("/tiers", appUrl).toString() },
    footer: ALWAYS_SENT,
  });
}

export type PremiumMessage =
  | z.output<typeof premiumRequestMessage>
  | z.output<typeof premiumDecidedMessage>
  | z.output<typeof premiumEndingMessage>
  | z.output<typeof premiumEndedMessage>;

export function renderPremiumMail(message: PremiumMessage, appUrl: string): RenderedMail {
  switch (message.template) {
    case "premium-request":
      return premiumRequestMail(message.data, appUrl);
    case "premium-decided":
      return premiumDecidedMail(message.data, appUrl);
    case "premium-ending":
      return premiumEndingMail(message.data, appUrl);
    default:
      return premiumEndedMail(message.data, appUrl);
  }
}
