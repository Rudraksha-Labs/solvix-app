import type { Executor } from "@/lib/db";
import type { ServerAiProvider } from "@/lib/env";
import type { AiProviderDraft, StoredAiProvider } from "@/lib/forms/ai-provider";
import { openSecret } from "@/lib/security";
import { readSetting } from "@/modules/settings";

import { TEMPERATURE } from "../steady";

import { callOptionsFor, takesPictures, type Connect, type ProviderConfig } from "./adapters";
import { askModel, type AskOutcome } from "./ask";
import type { ChecklistRequest } from "./checklist";
import { problemWords, type ProviderProblem } from "./problems";

/**
 * The Marking port (ticket 30; ADR 0006): the one function the rest of the application calls to
 * ask the AI Provider a checklist about a Writing answer. It reads the AI Provider Setting at each
 * call, so a change of provider applies to the next marking and never to one already made. The
 * key is opened here, on the server, and goes nowhere but to the provider.
 */

export type ProviderDeps = {
  /** The real adapters (`languageModelFor`), or a fake in tests. */
  readonly connect: Connect;
  /**
   * The AI Provider the server's environment sets; when given it is used and not the Setting
   * (owner, 10 December 2026; ADR 0003 revised).
   */
  readonly fromServer?: ServerAiProvider | null;
  /** The sealing key from the deploy values; null when there is none. */
  readonly sealingKey: Buffer | null;
  readonly now?: () => number;
};

const MARKING_TIMEOUT_MS = 90_000;
const CONNECTION_TIMEOUT_MS = 20_000;

export type MarkingOutcome =
  | (Extract<AskOutcome, { ok: true }> & { readonly provider: string; readonly model: string })
  | { readonly ok: false; readonly problem: ProviderProblem };

/** The saved provider, model and opened key; null when the key cannot be opened here. */
function savedConfig(stored: StoredAiProvider, sealingKey: Buffer | null): ProviderConfig | null {
  const apiKey = opened(stored, sealingKey);
  return apiKey === null ? null : { provider: stored.provider, model: stored.model, apiKey };
}

function opened(stored: StoredAiProvider, sealingKey: Buffer | null): string | null {
  if (sealingKey === null) return null;
  try {
    return openSecret(stored.key.sealed, sealingKey);
  } catch {
    return null;
  }
}

type Asked = { readonly timeoutMs: number; readonly temperature: number | null };

/** The request as this model may take it: without the picture when it cannot see one. */
function requestFor(config: ProviderConfig, request: ChecklistRequest): ChecklistRequest {
  const { picture, ...rest } = request;
  return picture !== undefined && takesPictures(config) ? request : rest;
}

async function ask(
  config: ProviderConfig,
  request: ChecklistRequest,
  deps: ProviderDeps,
  asked: Asked,
) {
  return askModel(deps.connect(config), requestFor(config, request), {
    timeoutMs: asked.timeoutMs,
    now: deps.now ?? Date.now,
    temperature: asked.temperature ?? TEMPERATURE,
    callOptions: callOptionsFor(config),
  });
}

/**
 * Asks this provider, model and key directly, the way Marking does (the provider's own options,
 * the picture rule, randomness off): for the hand-run check of a provider not yet saved.
 */
export function askThrough(
  config: ProviderConfig,
  request: ChecklistRequest,
  deps: ProviderDeps,
): Promise<AskOutcome> {
  return ask(config, request, deps, { timeoutMs: MARKING_TIMEOUT_MS, temperature: null });
}

/** The provider Marking uses now, with its calls a minute and temperature (null: Solvix's own). */
export type ProviderInUse =
  | {
      readonly ok: true;
      readonly config: ProviderConfig;
      readonly callsPerMinute: number;
      readonly temperature: number | null;
    }
  | { readonly ok: false; readonly problem: ProviderProblem };

function serverInUse(server: ServerAiProvider): ProviderInUse {
  return {
    ok: true,
    config: { provider: server.provider, model: server.model, apiKey: server.apiKey },
    callsPerMinute: server.callsPerMinute,
    temperature: server.temperature,
  };
}

/** The server's AI Provider when its environment sets one, otherwise the Setting. */
export async function providerInUse(db: Executor, deps: ProviderDeps): Promise<ProviderInUse> {
  const server = deps.fromServer ?? null;
  if (server !== null) return serverInUse(server);
  const stored = await readSetting(db, "aiProvider");
  if (stored === null) return { ok: false, problem: { kind: "not-set" } };
  const config = savedConfig(stored, deps.sealingKey);
  if (config === null) return { ok: false, problem: { kind: "unreadable-key" } };
  return { ok: true, config, callsPerMinute: stored.callsPerMinute, temperature: null };
}

/** Ask the provider in use the checklist; the provider and model are given back to record. */
export async function askChecklist(
  db: Executor,
  request: ChecklistRequest,
  deps: ProviderDeps,
): Promise<MarkingOutcome> {
  const inUse = await providerInUse(db, deps);
  if (!inUse.ok) return inUse;
  const { config, temperature } = inUse;
  const outcome = await ask(config, request, deps, { timeoutMs: MARKING_TIMEOUT_MS, temperature });
  return outcome.ok ? { ...outcome, provider: config.provider, model: config.model } : outcome;
}

/** The tiny request "Test the connection" sends: one question about one sentence. */
export const CONNECTION_CHECK: ChecklistRequest = {
  task: "Write one sentence about the sky.",
  modelAnswer: "The sky is clear and blue this morning.",
  answer: "The sky is blue today.",
  criteria: [],
  questions: [{ id: "colour", text: "Does the answer name a colour?" }],
  commentOn: [],
};

export type ConnectionOutcome = {
  readonly ok: boolean;
  /** What to tell the Admin, in plain words. */
  readonly words: string;
  /** For the log line: the kind of problem, never the provider's message. */
  readonly problem: ProviderProblem["kind"] | null;
};

/**
 * The key to test with: the one just pasted, the server's for its own provider, or the saved one
 * for the same provider.
 */
async function keyToTest(db: Executor, draft: AiProviderDraft, deps: ProviderDeps) {
  if (draft.newKey !== "") return draft.newKey;
  const server = deps.fromServer ?? null;
  if (server?.provider === draft.provider) return server.apiKey;
  const stored = await readSetting(db, "aiProvider");
  if (stored?.provider !== draft.provider) return { kind: "no-key" } as const;
  return opened(stored, deps.sealingKey) ?? ({ kind: "unreadable-key" } as const);
}

const failed = (problem: ProviderProblem, model: string): ConnectionOutcome => ({
  ok: false,
  words: problemWords(problem, model),
  problem: problem.kind,
});

/**
 * "Test the connection" (story 245): the provider, model and key on the page (the saved key when
 * none is pasted) are sent the tiny checklist; success says how long it took.
 */
export async function testConnection(
  db: Executor,
  draft: AiProviderDraft,
  deps: ProviderDeps,
): Promise<ConnectionOutcome> {
  const { provider, model } = draft;
  const apiKey = await keyToTest(db, draft, deps);
  if (typeof apiKey !== "string") return failed(apiKey, model);
  const outcome = await ask({ provider, model, apiKey }, CONNECTION_CHECK, deps, {
    timeoutMs: CONNECTION_TIMEOUT_MS,
    temperature: null,
  });
  if (!outcome.ok) return failed(outcome.problem, model);
  const seconds = (outcome.milliseconds / 1000).toFixed(1);
  return { ok: true, words: `Connected. ${model} answered in ${seconds} s.`, problem: null };
}
