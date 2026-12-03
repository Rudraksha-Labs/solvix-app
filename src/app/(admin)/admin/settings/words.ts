import type { FormState } from "@/lib/entry/server";
import type {
  MockKind,
  PremiumSetting,
  TierSetting,
  TrialSetting,
  WritingMarking,
} from "@/lib/forms/settings";
import type { SettingChangeResult } from "@/modules/settings";

import type { AdminRefusal } from "../../../_server/admin";

/**
 * What the Settings page says and how its forms hold what is typed (ticket 10; prototype: Admin,
 * Settings). Pure, for the page and its tests.
 */

export const SAVED = "Saved. This is live now.";
const SOMETHING_WRONG = "Something went wrong. Please try again.";

/** What a save answered, as the page receives it. */
export type SaveAnswer = SettingChangeResult | AdminRefusal;

export type SaveOutcome =
  | { readonly kind: "saved" }
  | { readonly kind: "problems"; readonly problems: Readonly<Record<string, string>> }
  | { readonly kind: "failed"; readonly message: string };

/** A save's answer as what to show: saved, the reasons it was refused, or a short failure. */
export function saveOutcome(answer: FormState<SaveAnswer>): SaveOutcome {
  const data = answer?.ok === true ? answer.data : null;
  if (data === null || "problem" in data)
    return { kind: "failed", message: `Not saved. ${SOMETHING_WRONG}` };
  return data.ok ? { kind: "saved" } : { kind: "problems", problems: data.problems };
}

/** The line at the top of a section that was not saved (prototype). */
export function notSavedWords(problems: Readonly<Record<string, string>>): string {
  const messages = Object.values(problems);
  if (messages.length === 1) return `Not saved. ${messages[0] ?? ""}`;
  return `Not saved. ${String(messages.length)} values cannot be saved. Each is marked below.`;
}

/** A Tier as its form holds it: numbers as the text in their fields. */
export type TierFields = {
  readonly name: string;
  readonly price: string;
  readonly description: string;
  readonly allowance: Readonly<Record<MockKind, string>>;
  readonly result: {
    readonly bandScore: boolean;
    readonly explanations: boolean;
    readonly writingMarking: WritingMarking;
  };
};

export function tierFieldsOf(tier: TierSetting): TierFields {
  const { express, module, full } = tier.allowance;
  return {
    name: tier.name,
    price: tier.price === null ? "" : String(tier.price),
    description: tier.description,
    allowance: { express: String(express), module: String(module), full: String(full) },
    result: { ...tier.result },
  };
}

export type PremiumFields = {
  readonly paymentInstructions: string;
  readonly defaultPeriodMonths: string;
};

export function premiumFieldsOf(premium: PremiumSetting): PremiumFields {
  return {
    paymentInstructions: premium.paymentInstructions,
    defaultPeriodMonths: String(premium.defaultPeriodMonths),
  };
}

export type TrialFields = { readonly tierRank: string; readonly days: string };

export function trialFieldsOf(trial: TrialSetting): TrialFields {
  return { tierRank: String(trial.tierRank), days: String(trial.days) };
}
