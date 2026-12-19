import { createOpenAI } from "@ai-sdk/openai";

import type { LlmAdapter } from "./adapter";

/** OpenAI: every model Solvix pins takes a picture; no options of its own. */
export const openai: LlmAdapter = {
  model: (apiKey, modelId) => createOpenAI({ apiKey })(modelId),
  seesPictures: () => true,
  callOptions: () => ({}),
};
