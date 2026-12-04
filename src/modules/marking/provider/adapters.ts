import { createAnthropic } from "@ai-sdk/anthropic";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createOpenAI } from "@ai-sdk/openai";
import type { LanguageModel } from "ai";

import type { AiProvider } from "@/lib/forms/ai-provider";

/**
 * The real adapters behind the Marking port (ticket 30; ADR 0006), through the Vercel AI SDK: one
 * for each provider an Admin may choose. Never used by automated tests, which connect a fake.
 */

export type ProviderConfig = {
  readonly provider: AiProvider;
  readonly model: string;
  readonly apiKey: string;
};

/** Turns a provider, model and key into a model to ask; tests pass a fake instead. */
export type Connect = (config: ProviderConfig) => LanguageModel;

export const languageModelFor: Connect = ({ provider, model, apiKey }) => {
  switch (provider) {
    case "google":
      return createGoogleGenerativeAI({ apiKey })(model);
    case "openai":
      return createOpenAI({ apiKey })(model);
    case "anthropic":
      return createAnthropic({ apiKey })(model);
  }
};
