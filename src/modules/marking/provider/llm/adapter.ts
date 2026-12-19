import type { generateText, LanguageModel } from "ai";

/** Options asked of one provider alone, as the Vercel AI SDK takes them. */
export type CallOptions = NonNullable<Parameters<typeof generateText>[0]["providerOptions"]>;

/**
 * One provider in the LLM factory (owner, 10 December 2026): how to reach its model, and what is
 * true of that provider alone. Everything every provider shares (the instructions, the data,
 * randomness off, the seed, the reply's shape and length) is asked the same way of all, in ask.ts.
 */
export type LlmAdapter = {
  /** The model to ask, with this key. */
  readonly model: (apiKey: string, modelId: string) => LanguageModel;
  /** Whether this model can be sent a task's picture. */
  readonly seesPictures: (modelId: string) => boolean;
  /** Options of this provider's own for this model; none for most. */
  readonly callOptions: (modelId: string) => CallOptions;
};
