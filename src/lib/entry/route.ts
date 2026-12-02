import "server-only";

import { z } from "zod";

import { appOrigin } from "@/lib/env";
import { appLogger, correlationIdFrom, errorFields, type Logger } from "@/lib/logger";
import { isSameOrigin } from "@/lib/security/origin";

import { safeError, type Parsed, type SafeError } from "./errors";
import { entriesToObject, parseStrict, type EntrySchema } from "./parse";
import { errorResponse } from "./respond";

/**
 * Every route handler is written with `defineRoute` (ADR 0010; the `solvix/entry-points` lint
 * rule refuses any other). It refuses a change from another origin, checks the address
 * parameters, the search parameters and the JSON body with strict schemas, limits the body's
 * size, logs one line with the request's correlation id, and answers a thrown error with a short
 * safe message. Every route names all three parts; `noInput` is the schema of an empty one.
 */

/** The schema of a part that must be empty. */
export const noInput = z.strictObject({});

/** A JSON body larger than this is refused unless the route sets its own `maxBodyBytes`. */
export const DEFAULT_MAX_BODY_BYTES = 64 * 1024;

export type RouteSchemas<P extends EntrySchema, Q extends EntrySchema, B extends EntrySchema> = {
  readonly params: P;
  readonly query: Q;
  readonly body: B;
  readonly maxBodyBytes?: number;
};

export type RouteInput<P extends EntrySchema, Q extends EntrySchema, B extends EntrySchema> = {
  readonly params: z.output<P>;
  readonly query: z.output<Q>;
  readonly body: z.output<B>;
};

export type RouteContext = {
  readonly request: Request;
  readonly correlationId: string;
  readonly logger: Logger;
};

/** What Next.js calls: the request and a promise of the address parameters. */
export type RouteHandler = (
  request: Request,
  context: { params: Promise<unknown> },
) => Promise<Response>;

type Handler<P extends EntrySchema, Q extends EntrySchema, B extends EntrySchema> = (
  input: RouteInput<P, Q, B>,
  context: RouteContext,
) => Promise<Response>;

async function readJson(request: Request, maxBytes: number): Promise<Parsed<unknown>> {
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (declared > maxBytes) return { ok: false, error: safeError("too_large") };
  const text = await request.text();
  if (Buffer.byteLength(text) > maxBytes) return { ok: false, error: safeError("too_large") };
  if (text === "") return { ok: true, data: {} };
  try {
    return { ok: true, data: JSON.parse(text) };
  } catch {
    return { ok: false, error: safeError("invalid_input") };
  }
}

async function parseBody<B extends EntrySchema>(
  request: Request,
  schemas: RouteSchemas<EntrySchema, EntrySchema, B>,
): Promise<Parsed<z.output<B>>> {
  const raw = await readJson(request, schemas.maxBodyBytes ?? DEFAULT_MAX_BODY_BYTES);
  return raw.ok ? parseStrict(schemas.body, raw.data) : raw;
}

type Parts<P extends EntrySchema, Q extends EntrySchema, B extends EntrySchema> =
  | { readonly ok: true; readonly data: RouteInput<P, Q, B> }
  | { readonly ok: false; readonly error: SafeError };

async function parseParts<P extends EntrySchema, Q extends EntrySchema, B extends EntrySchema>(
  request: Request,
  rawParams: unknown,
  schemas: RouteSchemas<P, Q, B>,
): Promise<Parts<P, Q, B>> {
  const params = parseStrict(schemas.params, rawParams ?? {});
  if (!params.ok) return params;
  const query = parseStrict(
    schemas.query,
    entriesToObject(new URL(request.url).searchParams.entries()),
  );
  if (!query.ok) return query;
  const body = await parseBody(request, schemas);
  if (!body.ok) return body;
  return { ok: true, data: { params: params.data, query: query.data, body: body.data } };
}

async function respond<P extends EntrySchema, Q extends EntrySchema, B extends EntrySchema>(
  request: Request,
  rawParams: unknown,
  schemas: RouteSchemas<P, Q, B>,
  handler: Handler<P, Q, B>,
  context: RouteContext,
): Promise<Response> {
  if (!isSameOrigin({ method: request.method, headers: request.headers, appOrigin: appOrigin() })) {
    context.logger.warn("refused a change from another origin", { reason: "origin" });
    return errorResponse("forbidden");
  }
  const parts = await parseParts(request, rawParams, schemas);
  if (!parts.ok) {
    context.logger.warn("refused input", { reason: parts.error.code });
    return errorResponse(parts.error);
  }
  try {
    return await handler(parts.data, context);
  } catch (error) {
    context.logger.error("route handler failed", errorFields(error));
    return errorResponse("server_error");
  }
}

export function defineRoute<P extends EntrySchema, Q extends EntrySchema, B extends EntrySchema>(
  schemas: RouteSchemas<P, Q, B>,
  handler: Handler<P, Q, B>,
): RouteHandler {
  return async (request, routeContext) => {
    const started = Date.now();
    const correlationId = correlationIdFrom(request.headers);
    const logger = appLogger().withCorrelationId(correlationId);
    const response = await respond(request, await routeContext.params, schemas, handler, {
      request,
      correlationId,
      logger,
    });
    const path = new URL(request.url).pathname;
    logger.info("request handled", {
      method: request.method,
      path,
      status: response.status,
      durationMs: Date.now() - started,
    });
    return response;
  };
}
