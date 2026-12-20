import type { FormState } from "@/lib/entry/server";
import {
  AI_PROVIDER_DEFAULTS,
  AI_PROVIDERS,
  type AiProvider,
  type AiProviderSetting,
} from "@/lib/forms/ai-provider";
import {
  nameFromProvider,
  PAYMENT_METHODS_MAX,
  PROVIDERS,
  type PaymentMethod,
  type ProviderId,
} from "@/lib/forms/payment-methods";
import { fillPriceLine, periodWords } from "@/lib/forms/price-line";
import {
  amountWords,
  type MockKind,
  type PremiumSetting,
  type TierSetting,
  type TiersSetting,
  type TrialSetting,
  type WritingMarking,
} from "@/lib/forms/settings";
import type { ConnectionOutcome } from "@/modules/marking";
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

/** A Payment Method as its card holds it; no picture yet is an empty id. */
export type MethodFields = {
  readonly id: string;
  readonly provider: ProviderId;
  readonly name: string;
  readonly pictureFileId: string;
  readonly steps: string;
};

export type PremiumFields = {
  readonly paymentInstructions: string;
  readonly priceLine: string;
  readonly paymentMethods: readonly MethodFields[];
  readonly defaultPeriodMonths: string;
};

export function premiumFieldsOf(premium: PremiumSetting): PremiumFields {
  return {
    paymentInstructions: premium.paymentInstructions,
    priceLine: premium.priceLine,
    paymentMethods: premium.paymentMethods.map((method: PaymentMethod) => ({ ...method })),
    defaultPeriodMonths: String(premium.defaultPeriodMonths),
  };
}

/** A new Payment Method (prototype: "Add a payment method"): "Other", to be named. */
export function newMethod(id: string): MethodFields {
  return { id, provider: "other", name: "", pictureFileId: "", steps: "" };
}

/** Whether another method may be added (story 13: at most five). */
export function mayAddMethod(methods: readonly MethodFields[]): boolean {
  return methods.length < PAYMENT_METHODS_MAX;
}

/**
 * A method given another payment app (story 3): its name follows the app while the Admin has
 * not written one of their own (empty, or the old app's name).
 */
export function withPaymentApp(method: MethodFields, provider: ProviderId): MethodFields {
  const own = method.name !== "" && method.name !== PROVIDERS[method.provider].label;
  return { ...method, provider, name: own ? method.name : nameFromProvider(provider) };
}

/** The list with one method moved up (-1) or down (+1); unchanged at either end. */
export function moved(
  methods: readonly MethodFields[],
  index: number,
  by: -1 | 1,
): readonly MethodFields[] {
  const to = index + by;
  const [one, other] = [methods[index], methods[to]];
  if (one === undefined || other === undefined) return methods;
  return methods.map((method, at) => (at === index ? other : at === to ? one : method));
}

/**
 * The price line as Students will read it (story 23): `{prices}` filled in with the paid Tiers'
 * names and prices from Tiers, for the length being chosen; "No price line" when it is empty.
 */
export function priceLineSeen(draft: PremiumFields, tiers: TiersSetting): string {
  const per = periodWords(Number(draft.defaultPeriodMonths));
  const prices = [tiers[1], tiers[2]]
    .map((tier) => `${tier.name} ${amountWords(tier.price, per)}`)
    .join(", ");
  const line = fillPriceLine(draft.priceLine, prices);
  return line === "" ? "No price line" : line;
}

export type TrialFields = { readonly tierRank: string; readonly days: string };

export function trialFieldsOf(trial: TrialSetting): TrialFields {
  return { tierRank: String(trial.tierRank), days: String(trial.days) };
}

/**
 * The AI Provider as the page shows it (ticket 30): the key only by its last four characters.
 * The sealed key never reaches the browser.
 */
export type AiProviderShown = {
  readonly provider: AiProvider;
  readonly model: string;
  readonly callsPerMinute: number;
  readonly keyEnding: string;
} | null;

export function aiProviderShownOf(setting: AiProviderSetting): AiProviderShown {
  if (setting === null) return null;
  const { provider, model, callsPerMinute, key } = setting;
  return { provider, model, callsPerMinute, keyEnding: key.ending };
}

/**
 * The AI Provider the server's environment sets, as the page shows it (owner, 10 December 2026):
 * the key only by its last four characters. Null when the environment sets none.
 */
export type ServerAiShown = {
  readonly provider: AiProvider;
  readonly model: string;
  readonly callsPerMinute: number;
  readonly keyEnding: string;
  /** Randomness as set by the server; 0 is off. */
  readonly temperature: number;
} | null;

/** The AI Provider as its form holds it. */
export type AiProviderFields = {
  readonly provider: AiProvider;
  readonly model: string;
  readonly callsPerMinute: string;
  readonly newKey: string;
};

/** A new form starts on the first provider, 30 calls a minute, with nothing else filled in. */
/** A provider's suggested model and calls a minute, as the form's fields (owner, 10 December). */
function defaultsOf(provider: AiProvider): Pick<AiProviderFields, "model" | "callsPerMinute"> {
  const { model, callsPerMinute } = AI_PROVIDER_DEFAULTS[provider];
  return { model, callsPerMinute: String(callsPerMinute) };
}

/**
 * Another provider chosen in the form (owner, 10 December 2026): its suggested model and calls a
 * minute replace the old provider's, unless the Admin had typed their own.
 */
export function withProvider(draft: AiProviderFields, provider: AiProvider): AiProviderFields {
  const old = defaultsOf(draft.provider);
  const next = defaultsOf(provider);
  return {
    ...draft,
    provider,
    model: draft.model === "" || draft.model === old.model ? next.model : draft.model,
    callsPerMinute:
      draft.callsPerMinute === old.callsPerMinute ? next.callsPerMinute : draft.callsPerMinute,
  };
}

export function aiProviderFieldsOf(shown: AiProviderShown): AiProviderFields {
  const first = AI_PROVIDERS[0];
  if (shown === null) return { provider: first, ...defaultsOf(first), newKey: "" };
  const { provider, model, callsPerMinute } = shown;
  return { provider, model, callsPerMinute: String(callsPerMinute), newKey: "" };
}

/** What "Test the connection" found, as the page shows it. */
export type Tested = { readonly ok: boolean; readonly words: string };

/** The test's answer in words; anything but a clear answer is a short failure. */
export function connectionWords(answer: FormState<ConnectionOutcome | AdminRefusal>): Tested {
  const data = answer?.ok === true ? answer.data : null;
  if (data === null || ("problem" in data && !("words" in data)))
    return { ok: false, words: "Could not test the connection. Check the fields above." };
  return { ok: data.ok, words: data.words };
}
