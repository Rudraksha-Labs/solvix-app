import { createGroq } from "@ai-sdk/groq";

import type { LlmAdapter } from "./adapter";

/**
 * Groq (owner, 10 December 2026). Only some of its models take a picture; the others read text,
 * and the Model Answer still says what the picture shows. Its gpt-oss models think briefly before
 * answering: on a live Task 2 marking, full thinking ran past the reply's room, while brief
 * thinking kept a call near 4,000 tokens with the same bands. No other Groq model is sent that
 * option, as some refuse an option they do not have.
 */
const SEEING = new Set(["qwen/qwen3.8-27b", "meta-models/muse-spark-open"]);

export const groq: LlmAdapter = {
  model: (apiKey, modelId) => createGroq({ apiKey })(modelId),
  seesPictures: (modelId) => SEEING.has(modelId),
  callOptions: (modelId) =>
    modelId.startsWith("openai/gpt-oss") ? { groq: { reasoningEffort: "low" } } : {},
};
