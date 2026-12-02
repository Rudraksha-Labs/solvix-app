import { safeError, type SafeError, type SafeErrorCode } from "./errors";

const STATUS: Readonly<Record<SafeErrorCode, number>> = {
  invalid_input: 400,
  unknown_fields: 400,
  forbidden: 403,
  not_found: 404,
  too_large: 413,
  rate_limited: 429,
  server_error: 500,
};

export function statusOf(error: SafeError): number {
  return STATUS[error.code];
}

/** A refusal as JSON: `{ "error": { "code", "message", "fields"? } }`, never what was sent. */
export function errorResponse(error: SafeError | SafeErrorCode): Response {
  const body = typeof error === "string" ? safeError(error) : error;
  return Response.json({ error: body }, { status: statusOf(body) });
}
