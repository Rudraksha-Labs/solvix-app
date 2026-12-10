import type { LanguageModel } from "ai";

import type { AiProvider } from "@/lib/forms/ai-provider";

import type { CallOptions, LlmAdapter } from "./llm/adapter";
import { anthropic } from "./llm/anthropic";
import { google } from "./llm/google";
import { groq } from "./llm/groq";
import { openai } from "./llm/openai";

/**
 * The LLM factory behind the Marking port (ticket 30; ADR 0006), through the Vercel AI SDK: one
 * adapter for each provider an Admin may choose, each in its own file under llm/, holding what is
 * true of that provider alone. Never used by automated tests to reach a provider: they connect a
 * fake, and the factory is asked only what a provider's model can take.
 */

export type ProviderConfig = {
  readonly provider: AiProvider;
  readonly model: string;
  readonly apiKey: string;
};

/** Turns a provider, model and key into a model to ask; tests pass a fake instead. */
export type Connect = (config: ProviderConfig) => LanguageModel;

const ADAPTERS: Readonly<Record<AiProvider, LlmAdapter>> = { google, openai, anthropic, groq };

export const languageModelFor: Connect = ({ provider, model, apiKey }) =>
  ADAPTERS[provider].model(apiKey, model);

type Chosen = Pick<ProviderConfig, "provider" | "model">;

/** Whether the model can be sent a task's picture. */
export function takesPictures({ provider, model }: Chosen): boolean {
  return ADAPTERS[provider].seesPictures(model);
}

/** The provider's own options for this model; none for most. */
export function callOptionsFor({ provider, model }: Chosen): CallOptions {
  return ADAPTERS[provider].callOptions(model);
}

export type { CallOptions } from "./llm/adapter";
