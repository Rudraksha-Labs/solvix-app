import { z } from "zod";

import { defineForm } from "@/lib/entry";

import { jsonField, wholeNumber } from "./settings";

/**
 * The AI Provider Setting (ticket 30; stories 244 to 246; ADR 0006): which provider does the
 * Marking, its exact pinned model, the calls allowed a minute and its API key. The page and the
 * server action check the Admin's draft with `aiProviderDraft`; the Settings module stores
 * `aiProviderSetting`, where the key is sealed and only its last four characters are kept in
 * plain. Safe in the browser.
 */

/** The providers Solvix has an adapter for (the Vercel AI SDK's). Which one is used is a Setting. */
export const AI_PROVIDERS = ["google", "openai", "anthropic"] as const;
export type AiProvider = (typeof AI_PROVIDERS)[number];

export const AI_PROVIDER_WORDS: Readonly<Record<AiProvider, string>> = {
  google: "Google Gemini",
  openai: "OpenAI",
  anthropic: "Anthropic",
};

/**
 * What a pinned model id looks like for each provider: it ends in a version number or a date, so
 * it never points to a newer model later. A name without one is an alias and is refused.
 */
const PINNED: Readonly<Record<AiProvider, { readonly pattern: RegExp; readonly example: string }>> =
  {
    google: {
      pattern: /^gemini-[a-z0-9.-]+-(?:\d{3}|\d{2}-\d{2}|\d{2}-\d{4})$/,
      example: "gemini-2.0-flash-001",
    },
    openai: { pattern: /^[a-z][a-z0-9.-]*-\d{4}-\d{2}-\d{2}$/, example: "gpt-4o-2024-08-06" },
    anthropic: { pattern: /^claude-[a-z0-9.-]+-\d{8}$/, example: "claude-sonnet-4-5-20250929" },
  };

export function modelExample(provider: AiProvider): string {
  return PINNED[provider].example;
}

export const MODEL_MAX = 100;
export const CALLS_PER_MINUTE_MAX = 600;
export const API_KEY_MIN = 12;
export const API_KEY_MAX = 300;
const SEALED_MAX = 1000;
const ENDING_LENGTH = 4;

/** Why a model id cannot be used with this provider, or null when it is pinned. */
export function modelProblem(provider: AiProvider, model: string): string | null {
  const { pattern, example } = PINNED[provider];
  if (model === "") return `Give the model's exact name, such as ${example}.`;
  if (!/^[a-z0-9][a-z0-9.-]*$/.test(model))
    return `Use the model's id as the provider writes it, such as ${example}.`;
  if (model.includes("latest") || !pattern.test(model))
    return `That name can point to a newer model later, so Marking could change. Give the exact, pinned version, such as ${example}.`;
  return null;
}

const providerField = z.enum(AI_PROVIDERS, "Choose the AI Provider.");
const modelField = z
  .string("Give the model's exact name.")
  .trim()
  .max(MODEL_MAX, `Use at most ${String(MODEL_MAX)} characters.`);
const callsField = wholeNumber(
  `Give a whole number from 1 to ${String(CALLS_PER_MINUTE_MAX)}.`,
  CALLS_PER_MINUTE_MAX,
  `Give a whole number from 1 to ${String(CALLS_PER_MINUTE_MAX)}.`,
).refine((calls) => calls >= 1, `Give a whole number from 1 to ${String(CALLS_PER_MINUTE_MAX)}.`);

const KEY_WORDS = "That does not look like a whole key. Paste it again, or keep the old key.";

/** A newly pasted API key, or "" to keep the saved one. Never stored as typed. */
const newKeyField = z
  .string(KEY_WORDS)
  .trim()
  .max(API_KEY_MAX, KEY_WORDS)
  .refine(
    (key) => key === "" || (key.length >= API_KEY_MIN && /^[\x21-\x7e]+$/.test(key)),
    KEY_WORDS,
  );

type Pinned = { readonly provider: AiProvider; readonly model: string };

function pinnedRule(value: Pinned, context: z.RefinementCtx): void {
  const problem = modelProblem(value.provider, value.model);
  if (problem !== null) context.addIssue({ code: "custom", path: ["model"], message: problem });
}

/** What an Admin sends from Settings › AI Provider. */
export const aiProviderDraft = z
  .strictObject({
    provider: providerField,
    model: modelField,
    callsPerMinute: callsField,
    newKey: newKeyField,
  })
  .superRefine(pinnedRule);

export type AiProviderDraft = z.output<typeof aiProviderDraft>;
export type AiProviderDraftInput = z.input<typeof aiProviderDraft>;

/** The stored key: sealed (lib/security), and its last four characters to show. */
const storedKey = z.strictObject({
  sealed: z
    .string()
    .regex(/^v1\.[A-Za-z0-9_.-]+$/)
    .max(SEALED_MAX),
  ending: z.string().length(ENDING_LENGTH),
});

/** The Setting as stored: null until an Admin first saves it ("Not set", TRD 5.3). */
export const aiProviderSetting = z.union([
  z.null(),
  z
    .strictObject({
      provider: providerField,
      model: modelField,
      callsPerMinute: callsField,
      key: storedKey,
    })
    .superRefine(pinnedRule),
]);

export type AiProviderSetting = z.output<typeof aiProviderSetting>;
export type StoredAiProvider = NonNullable<AiProviderSetting>;

/** The last four characters of a key: all of it that is ever shown again (story 246). */
export function keyEnding(key: string): string {
  return key.slice(-ENDING_LENGTH);
}

/** The AI Provider section's form, for saving and for "Test the connection". */
export const aiProviderForm = defineForm(z.strictObject({ value: jsonField(aiProviderDraft) }));
