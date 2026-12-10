import { APICallError } from "ai";
import { MockLanguageModelV4 } from "ai/test";

import {
  CHECKLIST_LEVELS,
  levelBand,
  type ChecklistQuestion,
  type Connect,
  type ProviderConfig,
} from "@/modules/marking";

/**
 * The fake AI Provider (spec, Testing Decisions; ADR 0006): a language model behind the Marking
 * port that answers the checklist it is sent, so the port's own code runs. It keeps every call,
 * answers each question with `answer` (yes to all by default), judges the whole answer under each
 * Criterion with `judge` (by default the band its own checklist answers reach, so the weighing
 * changes nothing), and can be told to fail. No test calls a real provider.
 */

type Question = { readonly id: string; readonly text: string };
type Sent = {
  readonly questions: Question[];
  readonly criteria: string[];
  readonly commentOn: string[];
  readonly answer: string;
};

export type FakeFailure =
  | { readonly kind: "status"; readonly status: number; readonly message?: string }
  | { readonly kind: "network" }
  | { readonly kind: "timeout" }
  /** Answers with this text (by default a reply with no answers). */
  | { readonly kind: "unfit"; readonly text?: string };

export type FakeCall = {
  readonly config: ProviderConfig;
  readonly system: string;
  readonly prompt: string;
  /** The images sent beside the text (a Writing task's picture), as their types. */
  readonly images: readonly string[];
  readonly temperature: number | undefined;
  readonly seed: number | undefined;
  readonly maxOutputTokens: number | undefined;
  /** What was asked of Groq alone, such as how much the model thinks first. */
  readonly groq: unknown;
};

export type FakeAiProvider = {
  readonly connect: Connect;
  readonly calls: () => readonly FakeCall[];
  /** How each question is answered from now on. */
  readonly answerWith: (answer: (question: Question, sent: Sent) => boolean) => void;
  /** The whole-answer band given under each Criterion from now on (null: as its checklist). */
  readonly judgeWith: (judge: ((criterion: string, index: number) => number) | null) => void;
  readonly failNext: (failure: FakeFailure) => void;
};

type Part = { readonly type: string; readonly text?: string; readonly mediaType?: string };
type Message = { readonly role: string; readonly content: string | readonly Part[] };

function textOf(messages: readonly Message[], role: string): string {
  return messages
    .filter((message) => message.role === role)
    .map((message) =>
      typeof message.content === "string"
        ? message.content
        : message.content.map((part) => part.text ?? "").join(""),
    )
    .join("\n");
}

/** The types of the files sent in the user's message (images arrive as file parts). */
function imagesOf(messages: readonly Message[]): readonly string[] {
  return messages.flatMap((message) =>
    typeof message.content === "string"
      ? []
      : message.content
          .filter((part) => part.type === "file" || part.type === "image")
          .map((part) => part.mediaType ?? "unknown"),
  );
}

function sentData(prompt: string): Sent {
  const json = /<data>\n([\s\S]*)\n<\/data>/.exec(prompt)?.[1] ?? "{}";
  const parsed: unknown = JSON.parse(json);
  if (typeof parsed !== "object" || parsed === null) throw new Error("no data block");
  return { questions: [], criteria: [], commentOn: [], answer: "", ...parsed };
}

const USAGE = {
  inputTokens: { total: 10, noCache: 10, cacheRead: undefined, cacheWrite: undefined },
  outputTokens: { total: 10, text: 10, reasoning: undefined },
};

function thrown(failure: FakeFailure): Error {
  if (failure.kind === "network") return new TypeError("fetch failed");
  if (failure.kind === "timeout")
    return new DOMException("The operation timed out.", "TimeoutError");
  return new APICallError({
    message: failure.kind === "status" ? (failure.message ?? "refused") : "refused",
    url: "https://provider.example/v1",
    requestBodyValues: {},
    statusCode: failure.kind === "status" ? failure.status : 400,
  });
}

type State = {
  answer: (question: Question, sent: Sent) => boolean;
  judge: ((criterion: string, index: number) => number) | null;
  failure: FakeFailure | null;
  readonly calls: FakeCall[];
};

const PREFIXES = [["ta", "tr"], ["cc"], ["lr"], ["gr"]] as const;
const CRITERIA = [0, 1, 2, 3] as const;

/** The band this fake's own checklist answers reach under one Criterion. */
function checklistBand(sent: Sent, given: Readonly<Record<string, boolean>>, index: number) {
  const prefixes: readonly string[] = PREFIXES[index] ?? [];
  const criterion = CRITERIA[index] ?? 0;
  const questions: ChecklistQuestion[] = sent.questions.flatMap((question) => {
    const found = /^([a-z]+)-([4-9])[ab]$/.exec(question.id);
    const level = CHECKLIST_LEVELS.find((each) => String(each) === found?.[2]);
    if (level === undefined || !prefixes.includes(found?.[1] ?? "")) return [];
    return [{ ...question, criterion, level }];
  });
  return levelBand(questions, given);
}

function replyText(state: State, sent: Sent): string {
  const given = Object.fromEntries(
    sent.questions.map((question) => [question.id, state.answer(question, sent)]),
  );
  return JSON.stringify({
    overall: sent.criteria.map((criterion, index) => ({
      criterion,
      band:
        state.judge === null ? checklistBand(sent, given, index) : state.judge(criterion, index),
      reason: "A reason for the band.",
    })),
    answers: sent.questions.map((question) => ({ id: question.id, yes: given[question.id] })),
    comments: sent.commentOn.map((criterion) => ({
      criterion,
      wentWell: [{ text: "A point done well.", quote: sent.answer.slice(0, 20) }],
      wentWrong: [{ text: "A point to work on.", quote: sent.answer.slice(0, 20) }],
    })),
  });
}

function fakeModel(state: State, config: ProviderConfig): MockLanguageModelV4 {
  return new MockLanguageModelV4({
    provider: config.provider,
    modelId: config.model,
    doGenerate: (options) => {
      const messages: readonly Message[] = options.prompt;
      const prompt = textOf(messages, "user");
      state.calls.push({
        ...{ config, system: textOf(messages, "system"), prompt, images: imagesOf(messages) },
        ...{ temperature: options.temperature, seed: options.seed },
        ...{ maxOutputTokens: options.maxOutputTokens, groq: options.providerOptions?.["groq"] },
      });
      const failure = state.failure;
      state.failure = null;
      if (failure !== null && failure.kind !== "unfit") return Promise.reject(thrown(failure));
      const text =
        failure === null ? replyText(state, sentData(prompt)) : (failure.text ?? '{"answers":[]}');
      return Promise.resolve({
        content: [{ type: "text", text }],
        finishReason: { unified: "stop", raw: undefined },
        usage: USAGE,
        warnings: [],
      });
    },
  });
}

export function fakeAiProvider(): FakeAiProvider {
  const state: State = { answer: () => true, judge: null, failure: null, calls: [] };
  return {
    connect: (config) => fakeModel(state, config),
    calls: () => state.calls,
    answerWith: (answer) => {
      state.answer = answer;
    },
    judgeWith: (judge) => {
      state.judge = judge;
    },
    failNext: (failure) => {
      state.failure = failure;
    },
  };
}
