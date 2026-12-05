import "server-only";

import { headers } from "next/headers";
import { unstable_rethrow } from "next/navigation";
import type { z } from "zod";

import { appOrigin } from "@/lib/env";
import { appLogger, correlationIdFrom, errorFields, type Logger } from "@/lib/logger";
import { isSameOrigin } from "@/lib/security/origin";

import { safeError, type SafeError } from "./errors";
import type { Form } from "./form";
import { entriesToObject, parseStrict, type EntrySchema } from "./parse";

/**
 * Every server action is written with `defineAction` or `defineFormAction` (ADR 0010; the
 * `solvix/entry-points` lint rule refuses any other export in a "use server" file). Each call
 * is refused unless it comes from the application's own origin, its input is checked with a
 * strict schema, and a thrown error becomes a short safe message, logged with the request's
 * correlation id and never with what was sent.
 */

export type ActionResult<T> =
  { readonly ok: true; readonly data: T } | { readonly ok: false; readonly error: SafeError };

/** What `useActionState` holds: nothing before the first submit, then the last result. */
export type FormState<T> = ActionResult<T> | null;

export type ActionContext = { readonly correlationId: string; readonly logger: Logger };

type ActionHandler<S extends EntrySchema, R> = (
  input: z.output<S>,
  context: ActionContext,
) => Promise<R>;

/**
 * Who may call an action, asked after the origin check and before the input is read: either who
 * is asking, or the answer every refused caller gets. A refused caller never reaches the schema,
 * so the answer is the same whatever they send (ticket 44).
 */
export type Gate<W, R> = (
  context: ActionContext,
) => Promise<{ readonly who: W } | { readonly refused: R }>;

type GatedHandler<S extends EntrySchema, W, R> = (
  input: z.output<S>,
  context: ActionContext,
  who: W,
) => Promise<R>;

async function requestContext(): Promise<ActionContext & { readonly sameOrigin: boolean }> {
  const incoming = await headers();
  const correlationId = correlationIdFrom(incoming);
  const sameOrigin = isSameOrigin({ method: "POST", headers: incoming, appOrigin: appOrigin() });
  return { correlationId, logger: appLogger().withCorrelationId(correlationId), sameOrigin };
}

/** Anyone may call it (sign-up, log-in, the theme): the handler alone decides. */
const OPEN: Gate<null, never> = () => Promise.resolve({ who: null });

async function runHandler<R>(
  context: ActionContext,
  run: () => Promise<R>,
): Promise<ActionResult<R>> {
  try {
    return { ok: true, data: await run() };
  } catch (error) {
    // A redirect() or notFound() from the handler is Next.js's own control flow: pass it on.
    unstable_rethrow(error);
    context.logger.error("server action failed", errorFields(error));
    return { ok: false, error: safeError("server_error") };
  }
}

async function runAction<S extends EntrySchema, W, R>(
  schema: S,
  gate: Gate<W, R>,
  handler: GatedHandler<S, W, R>,
  input: unknown,
): Promise<ActionResult<R>> {
  const context = await requestContext();
  if (!context.sameOrigin) {
    context.logger.warn("refused an action from another origin", { reason: "origin" });
    return { ok: false, error: safeError("forbidden") };
  }
  const allowed = await runHandler(context, () => gate(context));
  if (!allowed.ok) return allowed;
  if ("refused" in allowed.data) return { ok: true, data: allowed.data.refused };
  const parsed = parseStrict(
    schema,
    input instanceof FormData ? entriesToObject(input.entries()) : input,
  );
  if (!parsed.ok) {
    context.logger.warn("refused input", { reason: parsed.error.code });
    return parsed;
  }
  const { who } = allowed.data;
  return runHandler(context, () => handler(parsed.data, context, who));
}

/**
 * A server action that asks `gate` who is calling before it reads the input (the admin area's and
 * the Student side's actions); the handler is told who.
 */
export function defineGatedAction<S extends EntrySchema, W, R>(
  schema: S,
  gate: Gate<W, R>,
  handler: GatedHandler<S, W, R>,
): (input: unknown) => Promise<ActionResult<R>> {
  return async (input) => runAction(schema, gate, handler, input);
}

/** A form's server action for `useActionState` with a gate, as defineGatedAction. */
export function defineGatedFormAction<S extends EntrySchema, W, R>(
  form: Form<S>,
  gate: Gate<W, R>,
  handler: GatedHandler<S, W, R>,
): (previous: FormState<R>, data: FormData) => Promise<FormState<R>> {
  return async (_previous, data) => runAction(form.schema, gate, handler, data);
}

/** A server action taking a plain object or form data, checked with `schema`. */
export function defineAction<S extends EntrySchema, R>(
  schema: S,
  handler: ActionHandler<S, R>,
): (input: unknown) => Promise<ActionResult<R>> {
  return async (input) => runAction(schema, OPEN, (data, context) => handler(data, context), input);
}

/** A form's server action for `useActionState`, checked with the form's own schema. */
export function defineFormAction<S extends EntrySchema, R>(
  form: Form<S>,
  handler: ActionHandler<S, R>,
): (previous: FormState<R>, data: FormData) => Promise<FormState<R>> {
  return async (_previous, data) =>
    runAction(form.schema, OPEN, (entry, context) => handler(entry, context), data);
}
