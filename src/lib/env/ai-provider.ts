import { AI_PROVIDER_DEFAULTS, type AiProvider } from "@/lib/forms/ai-models";

import type { Env } from "./env";

/**
 * The AI Provider the server's environment sets (owner, 10 December 2026; ADR 0003 revised):
 * when PROVIDER and API_KEY are given it is used for Marking instead of the Setting. The
 * model and calls a minute default to the provider's suggestion; the temperature to null (Solvix's
 * own, 0). Read on the server only; the key never leaves it.
 */
export type ServerAiProvider = {
  readonly provider: AiProvider;
  readonly model: string;
  readonly apiKey: string;
  readonly callsPerMinute: number;
  readonly temperature: number | null;
};

export function serverAiProvider(env: Env): ServerAiProvider | null {
  if (env.PROVIDER === undefined || env.API_KEY === undefined) return null;
  const suggested = AI_PROVIDER_DEFAULTS[env.PROVIDER];
  return {
    provider: env.PROVIDER,
    model: env.MODEL ?? suggested.model,
    apiKey: env.API_KEY,
    callsPerMinute: env.CALLS_PER_MINUTE ?? suggested.callsPerMinute,
    temperature: env.TEMPERATURE ?? null,
  };
}
