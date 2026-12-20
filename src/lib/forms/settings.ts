import { z } from "zod";

import { defineForm } from "@/lib/entry";

import { bandTablesSetting } from "./band-tables";
import { paymentMethodsSchema } from "./payment-methods";
import { PRICE_LINE_MAX, PRICE_LINE_START } from "./price-line";

/**
 * The Settings an Admin changes on the Settings page (ticket 10; stories 234 to 242; ADR 0003):
 * the three Tiers, Premium (payment instructions and the default Premium Period) and the Trial.
 * One schema each, used by the page to say at once what is wrong, by the server action at the
 * boundary, and by the Settings module, which checks again before it stores anything. Every
 * message says what to do (story 242). Safe to import in the browser.
 */

/** A Tier's rank: 0 the free Tier, 1 the lower paid Tier, 2 the higher (DS-9). */
export const TIER_RANKS = [0, 1, 2] as const;
export type TierRank = (typeof TIER_RANKS)[number];

/** How deep a Writing Module Mock's Marking goes on a Tier (story 235). */
export const WRITING_MARKING = ["none", "bands", "detailed"] as const;
export type WritingMarking = (typeof WRITING_MARKING)[number];

/** The kinds of mock a Monthly Allowance counts (story 234). */
export const MOCK_KINDS = ["express", "module", "full"] as const;
export type MockKind = (typeof MOCK_KINDS)[number];

/** The lengths a Premium Period may have by default, in months (prototype: Settings, Premium). */
export const PERIOD_MONTHS = [1, 2, 3, 6, 12] as const;

export const TIER_NAME_MAX = 30;
export const DESCRIPTION_MAX = 200;
export const INSTRUCTIONS_MAX = 2000;
export const ALLOWANCE_MAX = 9999;
export const PRICE_MAX = 1_000_000;
export const TRIAL_DAYS_MAX = 30;
const TYPED_MAX = 20;
const JSON_MAX = 20_000;

export const MOCK_KIND_WORDS: Readonly<Record<MockKind, string>> = {
  express: "Express Mocks",
  module: "Module Mocks",
  full: "Full Mocks",
};

/**
 * A whole number as typed or as stored, 0 or more and at most `max`: "-1", "2.5" and "" are
 * refused with `message`, never turned into a number (story 234: nothing is unlimited).
 */
export function wholeNumber(
  message: string,
  max: number,
  tooBig: string,
): z.ZodPipe<
  z.ZodPipe<
    z.ZodUnion<readonly [z.ZodNumber, z.ZodString]>,
    z.ZodTransform<number, number | string>
  >,
  z.ZodNumber
> {
  return z
    .union([z.number(), z.string().max(TYPED_MAX)], { error: message })
    .transform((typed, context) => {
      const text = String(typed).trim();
      if (/^\d{1,9}$/.test(text)) return Number(text);
      context.addIssue({ code: "custom", message });
      return z.NEVER;
    })
    .pipe(z.number().max(max, tooBig));
}

const allowanceField = (kind: MockKind) =>
  wholeNumber(
    `${MOCK_KIND_WORDS[kind]}: give a whole number, 0 or more.`,
    ALLOWANCE_MAX,
    `${MOCK_KIND_WORDS[kind]}: give ${String(ALLOWANCE_MAX)} or fewer.`,
  );

const PRICE_WORDS = "Write the price in rupees as a whole number, like 1500, or leave it empty.";

/** A price in whole rupees, or null for none; typed commas are allowed ("1,500"). */
const priceField = z
  .union([z.null(), z.number(), z.string().max(TYPED_MAX)], { error: PRICE_WORDS })
  .transform((typed, context) => {
    if (typed === null) return null;
    const text = String(typed).replace(/,/g, "").trim();
    if (text === "") return null;
    if (/^\d{1,9}$/.test(text)) return Number(text);
    context.addIssue({ code: "custom", message: PRICE_WORDS });
    return z.NEVER;
  })
  .pipe(z.number().max(PRICE_MAX, "Give a price of 1,000,000 or less.").nullable());

/** Plain text without control characters other than new lines and tabs; shown only as text. */
const NO_CONTROL = /^(?:[^\p{Cc}]|[\n\r\t])*$/u;

const tierName = z
  .string("A Tier needs a name.")
  .trim()
  .min(1, "A Tier needs a name.")
  .max(TIER_NAME_MAX, `Use at most ${String(TIER_NAME_MAX)} characters.`)
  .regex(/^[^<>\p{Cc}]*$/u, "Use letters, numbers and spaces, without < or >.");

const tierSchema = z.strictObject({
  name: tierName,
  price: priceField,
  description: z
    .string("Write a short description, or leave it empty.")
    .trim()
    .max(DESCRIPTION_MAX, `Use at most ${String(DESCRIPTION_MAX)} characters.`)
    .regex(/^[^\p{Cc}]*$/u, "Write the description on one line."),
  allowance: z.strictObject({
    express: allowanceField("express"),
    module: allowanceField("module"),
    full: allowanceField("full"),
  }),
  result: z.strictObject({
    bandScore: z.boolean("Choose whether the estimated Band Score is included."),
    explanations: z.boolean("Choose whether explanations are included."),
    writingMarking: z.enum(WRITING_MARKING, "Choose how Writing is marked."),
  }),
});

export type TierSetting = z.output<typeof tierSchema>;
export type TierDraft = z.input<typeof tierSchema>;

type Issue = { readonly path: readonly (string | number)[]; readonly message: string };

/** Two Tiers never share a name, whatever the case or spaces. */
function nameClashes(tiers: readonly TierSetting[]): Issue[] {
  const names = tiers.map((tier) => tier.name.toLowerCase());
  return names
    .map((name, rank) => ({ name, rank }))
    .filter(({ name, rank }) => names.indexOf(name) !== rank)
    .map(({ rank }) => ({ path: [rank, "name"], message: "Two Tiers cannot share a name." }));
}

/** The rules between fields of one Tier (story 242). */
function tierRules(tier: TierSetting, rank: number): Issue[] {
  const issues: Issue[] = [];
  if (rank === 0 && tier.price !== null)
    issues.push({
      path: [rank, "price"],
      message: `${tier.name} is the free Tier and has no price. Leave it empty.`,
    });
  if (tier.result.writingMarking !== "none" && !tier.result.bandScore)
    issues.push({
      path: [rank, "result", "writingMarking"],
      message: `Writing Marking gives Band Scores. Include the estimated Band Score for ${tier.name}, or set Writing Marking to None.`,
    });
  return issues;
}

/** The three Tiers, by rank (story 234 to 236). */
export const tiersSetting = z
  .tuple([tierSchema, tierSchema, tierSchema], "Give all three Tiers.")
  .superRefine((tiers, context) => {
    const issues = [...tiers.flatMap(tierRules), ...nameClashes(tiers)];
    issues.forEach((issue) => {
      context.addIssue({ code: "custom", path: [...issue.path], message: issue.message });
    });
  });

export type TiersSetting = z.output<typeof tiersSetting>;
export type TiersDraft = z.input<typeof tiersSetting>;

const priceLine = z
  .string("Write the price line, or leave it empty.")
  .trim()
  .max(PRICE_LINE_MAX, `Use at most ${String(PRICE_LINE_MAX)} characters.`)
  .regex(/^[^\p{Cc}]*$/u, "Write the price line on one line.");

/**
 * The payment instructions (since decision 240 a short message), the price line with
 * `{prices}` where the paid Tiers' prices go, the Payment Methods (decision 238) and the default
 * Premium Period (stories 237 and 238; Payment Methods work, stories 1 to 24). Every field is
 * required when an Admin saves.
 */
export const premiumSetting = z.strictObject({
  paymentInstructions: z
    .string("Write how to pay, or leave it empty for now.")
    .trim()
    .max(INSTRUCTIONS_MAX, `Use at most ${String(INSTRUCTIONS_MAX)} characters.`)
    .regex(NO_CONTROL, "Use plain text."),
  priceLine,
  paymentMethods: paymentMethodsSchema,
  defaultPeriodMonths: wholeNumber("Choose a length.", 12, "Choose a length.").refine(
    (months) => PERIOD_MONTHS.some((allowed) => allowed === months),
    "Choose 1, 2, 3, 6 or 12 months.",
  ),
});

/**
 * The Premium Setting as stored: a value saved before the price line and the Payment Methods
 * existed reads with the starting line and no method, so no migration is needed.
 */
export const storedPremiumSetting = premiumSetting.extend({
  priceLine: priceLine.default(PRICE_LINE_START),
  paymentMethods: paymentMethodsSchema.default([]),
});

export type PremiumSetting = z.output<typeof premiumSetting>;
export type PremiumDraft = z.input<typeof premiumSetting>;

const DAYS_WORDS = "Give the number of days as a whole number, such as 3.";

/** The Trial: which paid Tier it gives and for how many days (story 239). */
export const trialSetting = z.strictObject({
  tierRank: wholeNumber("Choose one of the paid Tiers.", 2, "Choose one of the paid Tiers.").refine(
    (rank) => rank > 0,
    "A Trial gives a paid Tier. Choose one of the paid Tiers.",
  ),
  days: wholeNumber(
    DAYS_WORDS,
    TRIAL_DAYS_MAX,
    `A Trial is a few days. Give ${String(TRIAL_DAYS_MAX)} or fewer; for longer, turn Premium on for the Student.`,
  ).refine((days) => days >= 1, "A Trial has to last at least 1 day."),
});

export type TrialSetting = z.output<typeof trialSetting>;
export type TrialDraft = z.input<typeof trialSetting>;

/**
 * A value sent as JSON text in one form field: parsed, then checked with `schema`. Lets one form
 * carry a whole section (three Tiers) through the admin action's strict form schema.
 */
export function jsonField<S extends z.ZodType>(
  schema: S,
): z.ZodPipe<z.ZodPipe<z.ZodString, z.ZodTransform<unknown, string>>, S> {
  return z
    .string()
    .max(JSON_MAX)
    .transform((text, context): unknown => {
      try {
        const parsed: unknown = JSON.parse(text);
        return parsed;
      } catch {
        context.addIssue({ code: "custom", message: "This is not valid." });
        return z.NEVER;
      }
    })
    .pipe(schema);
}

/** The Settings page's three forms: each sends its section's value as one field, `value`. */
export const tiersForm = defineForm(z.strictObject({ value: jsonField(tiersSetting) }));
export const premiumForm = defineForm(z.strictObject({ value: jsonField(premiumSetting) }));
export const trialForm = defineForm(z.strictObject({ value: jsonField(trialSetting) }));
/** The band tables (ticket 23, story 243). */
export const bandTablesForm = defineForm(z.strictObject({ value: jsonField(bandTablesSetting) }));

/**
 * What is wrong with a draft, by path ("1.allowance.express"), the first message for each; empty
 * when it may be saved. The page shows each under its field; the module returns the same.
 */
export function settingProblems(schema: z.ZodType, draft: unknown): Record<string, string> {
  const result = schema.safeParse(draft);
  return result.success ? {} : problemsOf(result.error);
}

/** A Zod error's messages by path, the first for each path. */
export function problemsOf(error: z.ZodError): Record<string, string> {
  const problems = new Map<string, string>();
  error.issues.forEach((issue) => {
    const path = issue.path.map(String).join(".");
    if (!problems.has(path)) problems.set(path, issue.message);
  });
  return Object.fromEntries(problems);
}

/** How each depth of Writing Marking is said, on the page and in the history. */
export const WRITING_MARKING_WORDS: Readonly<Record<WritingMarking, string>> = {
  none: "None",
  bands: "Band Scores with the counted facts",
  detailed: "Band Scores and what went wrong",
};

const RUPEES = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });

/** A Tier's price in words: "Rs 1,500", or "No price". */
export function priceWords(price: number | null): string {
  return price === null ? "No price" : `Rs ${RUPEES.format(price)}`;
}

/** A price with its period, "Rs 1,500 a month"; while none is set, says so. */
export function amountWords(amount: number | null, per: string): string {
  return amount === null ? "Price not set yet" : `${priceWords(amount)} ${per}`;
}

/** A length in months in words: "1 month", "3 months". */
export function monthsWords(months: number): string {
  return months === 1 ? "1 month" : `${String(months)} months`;
}

/** A Result feature on or off, in words. */
export function includedWords(included: boolean): string {
  return included ? "Included" : "Not included";
}
