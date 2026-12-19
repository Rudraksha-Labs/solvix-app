import { createAnthropic } from "@ai-sdk/anthropic";

import type { LlmAdapter } from "./adapter";

/** Anthropic: every Claude model Solvix pins takes a picture; no options of its own. */
export const anthropic: LlmAdapter = {
  model: (apiKey, modelId) => createAnthropic({ apiKey })(modelId),
  seesPictures: () => true,
  callOptions: () => ({}),
};
