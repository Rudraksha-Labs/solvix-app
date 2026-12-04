import {
  APICallError,
  LoadAPIKeyError,
  NoObjectGeneratedError,
  NoOutputGeneratedError,
  RetryError,
} from "ai";

/**
 * What went wrong when the provider was asked, in a few kinds the rest of Marking acts on and an
 * Admin can read (ticket 30, "the provider's error in plain words"). The provider's own message
 * is never kept: it can repeat part of the key.
 */
export type ProviderProblem =
  | { readonly kind: "not-set" }
  | { readonly kind: "no-key" }
  | { readonly kind: "unreadable-key" }
  | { readonly kind: "key" }
  | { readonly kind: "model" }
  | { readonly kind: "busy" }
  | { readonly kind: "unreachable" }
  | { readonly kind: "timeout" }
  | { readonly kind: "unfit" }
  | { readonly kind: "refused"; readonly status: number };

const HTTP = {
  badRequest: 400,
  unauthorised: 401,
  forbidden: 403,
  notFound: 404,
  tooMany: 429,
  server: 500,
};

function fromStatus(status: number | undefined, message: string): ProviderProblem {
  if (status === undefined || status >= HTTP.server) return { kind: "unreachable" };
  if (status === HTTP.unauthorised || status === HTTP.forbidden) return { kind: "key" };
  if (status === HTTP.badRequest && /api[ _-]?key/i.test(message)) return { kind: "key" };
  if (status === HTTP.notFound) return { kind: "model" };
  if (status === HTTP.tooMany) return { kind: "busy" };
  return { kind: "refused", status };
}

function isTimeout(error: unknown): boolean {
  return error instanceof Error && (error.name === "AbortError" || error.name === "TimeoutError");
}

export function problemOf(error: unknown): ProviderProblem {
  if (RetryError.isInstance(error)) return problemOf(error.lastError);
  if (APICallError.isInstance(error)) return fromStatus(error.statusCode, error.message);
  if (LoadAPIKeyError.isInstance(error)) return { kind: "key" };
  if (NoObjectGeneratedError.isInstance(error) || NoOutputGeneratedError.isInstance(error))
    return { kind: "unfit" };
  if (isTimeout(error)) return { kind: "timeout" };
  return { kind: "unreachable" };
}

type Kind = ProviderProblem["kind"];

/** The words for each problem that needs nothing more than its kind. */
const WORDS: Readonly<Record<Exclude<Kind, "model" | "refused">, string>> = {
  "not-set": "No AI Provider is set yet. Choose one, give its model and key, and save.",
  "no-key": "Paste the API key for this provider first.",
  "unreadable-key": "The saved key cannot be read on this server. Paste the key again and save.",
  key: "The provider refused the key. Check it, or replace it.",
  busy: "The provider says there are too many calls, or no quota left. Try again later, or check the plan.",
  unreachable: "Could not reach the provider. Try again in a minute.",
  timeout: "The provider did not answer in time. Try again in a minute.",
  unfit: "The provider answered, but not in the shape asked for. Try another model.",
};

/** A problem in plain words for an Admin (prototype: Settings, AI Provider). */
export function problemWords(problem: ProviderProblem, model: string): string {
  if (problem.kind === "model")
    return `The provider does not know the model ${model}. Check its exact name.`;
  if (problem.kind === "refused")
    return `The provider refused the request (error ${String(problem.status)}).`;
  return WORDS[problem.kind];
}
