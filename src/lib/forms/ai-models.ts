/**
 * The AI Providers Solvix has an adapter for, their suggested settings and what a pinned model id
 * looks like (ticket 30; ADR 0006). A leaf with no imports, so the env check (lib/env) and the
 * Settings form both read it. Safe in the browser.
 */

/** The providers Solvix has an adapter for (the Vercel AI SDK's). Which one is used is a Setting. */
export const AI_PROVIDERS = ["google", "openai", "anthropic", "groq"] as const;
export type AiProvider = (typeof AI_PROVIDERS)[number];

export const AI_PROVIDER_WORDS: Readonly<Record<AiProvider, string>> = {
  google: "Google Gemini",
  openai: "OpenAI",
  anthropic: "Anthropic",
  groq: "Groq",
};

/**
 * What the form fills in when an Admin picks a provider (owner, 10 December 2026): a pinned model
 * that marks well and its calls a minute, so only the API key has to be typed. Suggestions only:
 * the Admin can change either, and what is saved is the Setting (ADR 0003).
 */
export const AI_PROVIDER_DEFAULTS: Readonly<
  Record<AiProvider, { readonly model: string; readonly callsPerMinute: number }>
> = {
  google: { model: "gemini-2.0-flash-001", callsPerMinute: 30 },
  openai: { model: "gpt-4o-2024-08-06", callsPerMinute: 30 },
  anthropic: { model: "claude-sonnet-4-5-20250929", callsPerMinute: 30 },
  // Groq: a production model with strict JSON replies (owner, 10 December 2026); its free plan
  // allows few calls a minute.
  groq: { model: "openai/gpt-oss-120b", callsPerMinute: 10 },
};

/**
 * What a pinned model id looks like for each provider: it ends in a version number or a date, so
 * it never points to a newer model later. A name without one is an alias and is refused. Groq's
 * ids name fixed builds and carry no date; "latest" is still refused.
 */
const PINNED: Readonly<Record<AiProvider, { readonly pattern: RegExp; readonly example: string }>> =
  {
    google: {
      pattern: /^gemini-[a-z0-9.-]+-(?:\d{3}|\d{2}-\d{2}|\d{2}-\d{4})$/,
      example: "gemini-2.0-flash-001",
    },
    openai: { pattern: /^[a-z][a-z0-9.-]*-\d{4}-\d{2}-\d{2}$/, example: "gpt-4o-2024-08-06" },
    anthropic: { pattern: /^claude-[a-z0-9.-]+-\d{8}$/, example: "claude-sonnet-4-5-20250929" },
    // Groq serves fixed open-weight builds under their own ids, such as openai/gpt-oss-120b.
    groq: { pattern: /^[a-z0-9][a-z0-9./-]*$/, example: "openai/gpt-oss-120b" },
  };

export function modelExample(provider: AiProvider): string {
  return PINNED[provider].example;
}

export const MODEL_MAX = 100;
export const CALLS_PER_MINUTE_MAX = 600;
export const API_KEY_MIN = 12;
export const API_KEY_MAX = 300;

/** Why a model id cannot be used with this provider, or null when it is pinned. */
export function modelProblem(provider: AiProvider, model: string): string | null {
  const { pattern, example } = PINNED[provider];
  if (model === "") return `Give the model's exact name, such as ${example}.`;
  if (!/^[a-z0-9][a-z0-9./-]*$/.test(model) || model.split("/").length > 2 || model.endsWith("/"))
    return `Use the model's id as the provider writes it, such as ${example}.`;
  if (model.includes("latest") || !pattern.test(model))
    return `That name can point to a newer model later, so Marking could change. Give the exact, pinned version, such as ${example}.`;
  return null;
}
