import "server-only";

import type { z } from "zod";

import { appOrigin } from "@/lib/env";
import { appLogger, correlationIdFrom, errorFields } from "@/lib/logger";
import { isSameOrigin } from "@/lib/security/origin";

import { safeError, type Parsed } from "./errors";
import { entriesToObject, parseStrict, type EntrySchema } from "./parse";
import { errorResponse } from "./respond";
import type { RouteContext, RouteHandler } from "./route";

/**
 * A route that takes a file as its body (ticket 17: a Test import and a missing file), written
 * with `defineUploadRoute` (ADR 0010; the `solvix/entry-points` lint rule allows it beside
 * `defineRoute`). Who may upload is asked first: anyone else gets "not found" before anything is
 * read. The address and search parameters are checked with strict schemas; the body
 * must be one of the allowed content types, and is read as a stream that stops the moment it
 * passes `maxBodyBytes`. Its content is the handler's to check: it is never trusted.
 *
 * These addresses sit under `/api/admin/uploads/`, which the proxy does not see (the proxy would
 * buffer the body and cut it at 10 MB); so this helper refuses another origin itself.
 */

export const UPLOAD_ROUTES_PREFIX = "/api/admin/uploads/";

export type UploadSchemas<P extends EntrySchema, Q extends EntrySchema, A> = {
  readonly params: P;
  readonly query: Q;
  readonly maxBodyBytes: number;
  readonly contentTypes: readonly string[];
  /** Who may upload here, asked before the body is read; null answers "not found". */
  readonly allowed: () => Promise<A | null>;
  /**
   * Counts this upload against its limit (ticket 44), asked before the body is read: true when it
   * is one too many, answered with "too many attempts" (429).
   */
  readonly tooMany?: (actor: A, request: Request) => Promise<boolean>;
};

export type UploadInput<P extends EntrySchema, Q extends EntrySchema, A> = {
  readonly params: z.output<P>;
  readonly query: z.output<Q>;
  readonly body: Uint8Array;
  /** Who is uploading, as `allowed` found them. */
  readonly actor: A;
};

type Handler<P extends EntrySchema, Q extends EntrySchema, A> = (
  input: UploadInput<P, Q, A>,
  context: RouteContext,
) => Promise<Response>;

/** The body, or null as soon as it passes `maxBytes` (reading stops there at once). */
export async function readBodyUpTo(request: Request, maxBytes: number): Promise<Uint8Array | null> {
  if (Number(request.headers.get("content-length") ?? "0") > maxBytes) return null;
  const reader = request.body?.getReader();
  const pieces: Uint8Array[] = [];
  let size = 0;
  for (
    let read = await reader?.read();
    read !== undefined && !read.done;
    read = await reader?.read()
  ) {
    size += read.value.byteLength;
    if (size > maxBytes) {
      await reader?.cancel();
      return null;
    }
    pieces.push(read.value);
  }
  return new Uint8Array(Buffer.concat(pieces));
}

function contentTypeOf(request: Request): string {
  return (request.headers.get("content-type") ?? "").split(";")[0]?.trim().toLowerCase() ?? "";
}

async function parseUpload<P extends EntrySchema, Q extends EntrySchema, A>(
  request: Request,
  rawParams: unknown,
  schemas: UploadSchemas<P, Q, A>,
): Promise<Parsed<UploadInput<P, Q, A>>> {
  const actor = await schemas.allowed();
  if (actor === null) return { ok: false, error: safeError("not_found") };
  if ((await schemas.tooMany?.(actor, request)) === true)
    return { ok: false, error: safeError("rate_limited") };
  const params = parseStrict(schemas.params, rawParams ?? {});
  if (!params.ok) return params;
  const query = parseStrict(
    schemas.query,
    entriesToObject(new URL(request.url).searchParams.entries()),
  );
  if (!query.ok) return query;
  if (!schemas.contentTypes.includes(contentTypeOf(request)))
    return { ok: false, error: safeError("invalid_input") };
  const body = await readBodyUpTo(request, schemas.maxBodyBytes);
  if (body === null) return { ok: false, error: safeError("too_large") };
  return { ok: true, data: { params: params.data, query: query.data, body, actor } };
}

async function respond<P extends EntrySchema, Q extends EntrySchema, A>(
  request: Request,
  rawParams: unknown,
  schemas: UploadSchemas<P, Q, A>,
  handler: Handler<P, Q, A>,
  context: RouteContext,
): Promise<Response> {
  if (!isSameOrigin({ method: request.method, headers: request.headers, appOrigin: appOrigin() })) {
    context.logger.warn("refused a change from another origin", { reason: "origin" });
    return errorResponse("forbidden");
  }
  const parsed = await parseUpload(request, rawParams, schemas);
  if (!parsed.ok) {
    context.logger.warn("refused input", { reason: parsed.error.code });
    return errorResponse(parsed.error);
  }
  try {
    return await handler(parsed.data, context);
  } catch (error) {
    context.logger.error("route handler failed", errorFields(error));
    return errorResponse("server_error");
  }
}

export function defineUploadRoute<P extends EntrySchema, Q extends EntrySchema, A>(
  schemas: UploadSchemas<P, Q, A>,
  handler: Handler<P, Q, A>,
): RouteHandler {
  return async (request, routeContext) => {
    const started = Date.now();
    const correlationId = correlationIdFrom(request.headers);
    const logger = appLogger().withCorrelationId(correlationId);
    const context = { request, correlationId, logger };
    const response = await respond(request, await routeContext.params, schemas, handler, context);
    logger.info("request handled", {
      method: request.method,
      path: new URL(request.url).pathname,
      status: response.status,
      durationMs: Date.now() - started,
    });
    return response;
  };
}
