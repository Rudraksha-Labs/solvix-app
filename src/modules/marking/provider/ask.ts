import { generateText, Output, type LanguageModel, type ModelMessage } from "ai";

import { SEED, TEMPERATURE } from "../steady";

import {
  checklistRequest,
  fittingReply,
  replyShape,
  type ChecklistReply,
  type ChecklistRequest,
} from "./checklist";
import { problemOf, type ProviderProblem } from "./problems";
import { dataBlock, INSTRUCTIONS } from "./prompt";

/**
 * Asking one model the checklist (ADR 0006): randomness off and a fixed seed, the fixed
 * instructions, the request as data, and a reply checked against the request. No retries here:
 * retrying with growing waits is the Marking job's (ticket 31).
 */

export type AskOutcome =
  | { readonly ok: true; readonly reply: ChecklistReply; readonly milliseconds: number }
  | { readonly ok: false; readonly problem: ProviderProblem };

export type AskOptions = {
  readonly timeoutMs: number;
  /** The clock, in milliseconds; for the time the answer took. */
  readonly now: () => number;
};

/**
 * The user message: the data block, and the task's picture beside it as an image when it has one
 * (owner, 9 December 2026).
 */
function userMessage(request: ChecklistRequest): ModelMessage[] {
  const text = { type: "text", text: dataBlock(request) } as const;
  const picture = request.picture;
  if (picture === undefined) return [{ role: "user", content: [text] }];
  const image = { type: "image", image: picture.bytes, mediaType: picture.mediaType } as const;
  return [{ role: "user", content: [text, image] }];
}

async function generate(model: LanguageModel, request: ChecklistRequest, timeoutMs: number) {
  const { output } = await generateText({
    model,
    instructions: INSTRUCTIONS,
    messages: userMessage(request),
    output: Output.object({ schema: replyShape }),
    temperature: TEMPERATURE,
    seed: SEED,
    maxRetries: 0,
    timeout: timeoutMs,
  });
  return output;
}

export async function askModel(
  model: LanguageModel,
  request: ChecklistRequest,
  options: AskOptions,
): Promise<AskOutcome> {
  const checked = checklistRequest.parse(request);
  const started = options.now();
  try {
    const reply = fittingReply(await generate(model, checked, options.timeoutMs), checked);
    if (reply === null) return { ok: false, problem: { kind: "unfit" } };
    return { ok: true, reply, milliseconds: options.now() - started };
  } catch (error) {
    return { ok: false, problem: problemOf(error) };
  }
}
