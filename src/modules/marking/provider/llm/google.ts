import { createGoogleGenerativeAI } from "@ai-sdk/google";

import type { LlmAdapter } from "./adapter";

/** Google Gemini: every Gemini model Solvix pins takes a picture; no options of its own. */
export const google: LlmAdapter = {
  model: (apiKey, modelId) => createGoogleGenerativeAI({ apiKey })(modelId),
  seesPictures: () => true,
  callOptions: () => ({}),
};
