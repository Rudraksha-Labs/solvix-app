import { MockLanguageModelV4 } from "ai/test";
import { z } from "zod";

import type { Connect } from "./adapters";

/**
 * The local stand-in for the AI Provider (ticket 31): on this machine only (AI_STAND_IN=on, which
 * the environment refuses unless the site runs on localhost), the worker connects this instead of
 * the provider in Settings, so the local stack and its journeys show a Marking without a key or a
 * call to anyone. It judges every whole answer 7 under each Criterion, answers yes to every
 * question up to level 7 and no above, and at the
 * detailed depth says one fixed thing under each Criterion, quoting the answer's first words.
 * Never used in production.
 */

export const STAND_IN_PROVIDER = "stand-in";

const sentSchema = z.strictObject({
  checklistVersion: z.number(),
  task: z.string(),
  modelAnswer: z.string(),
  answer: z.string(),
  pictureAttached: z.boolean(),
  criteria: z.array(z.string()),
  questions: z.array(z.strictObject({ id: z.string(), text: z.string() })),
  commentOn: z.array(z.string()),
});

type Sent = z.output<typeof sentSchema>;

const HIGH_LEVEL = /-(8|9)[ab]$/;
/** The whole-answer band the stand-in gives every Criterion: the same as its checklist reaches. */
const STAND_IN_BAND = 7;
const QUOTE_WORDS = 6;

function sentIn(prompt: unknown): Sent {
  const text = JSON.stringify(prompt);
  const json = /<data>\\n(.*?)\\n<\/data>/.exec(text)?.[1] ?? "{}";
  const unescaped: unknown = JSON.parse(`"${json}"`);
  const data: unknown = JSON.parse(z.string().parse(unescaped));
  return sentSchema.parse(data);
}

function replyTo(sent: Sent): string {
  const quote = sent.answer.split(/\s+/).slice(0, QUOTE_WORDS).join(" ");
  return JSON.stringify({
    overall: sent.criteria.map((criterion) => ({
      criterion,
      band: STAND_IN_BAND,
      reason: "The local stand-in judges every answer the same way.",
    })),
    answers: sent.questions.map((question) => ({
      id: question.id,
      yes: !HIGH_LEVEL.test(question.id),
    })),
    comments: sent.commentOn.map((criterion) => ({
      criterion,
      wentWell: [{ text: "The local stand-in found this part clear.", quote }],
      wentWrong: [{ text: "The local stand-in marks every answer the same way.", quote }],
    })),
  });
}

const USAGE = {
  inputTokens: { total: 0, noCache: 0, cacheRead: undefined, cacheWrite: undefined },
  outputTokens: { total: 0, text: 0, reasoning: undefined },
};

export const standInConnect: Connect = (config) =>
  new MockLanguageModelV4({
    provider: STAND_IN_PROVIDER,
    modelId: config.model,
    doGenerate: (options) =>
      Promise.resolve({
        content: [{ type: "text", text: replyTo(sentIn(options.prompt)) }],
        finishReason: { unified: "stop", raw: undefined },
        usage: USAGE,
        warnings: [],
      }),
  });
