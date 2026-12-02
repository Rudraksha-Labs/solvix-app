import type { z } from "zod";

/**
 * The short, safe errors every entry point returns (ADR 0010). They never repeat what was sent:
 * no values, and no names of fields the schema does not know. Field names are the schema's own.
 */
export type SafeErrorCode =
  | "invalid_input"
  | "unknown_fields"
  | "too_large"
  | "forbidden"
  | "not_found"
  | "rate_limited"
  | "server_error";

export type SafeError = {
  readonly code: SafeErrorCode;
  readonly message: string;
  readonly fields?: Readonly<Record<string, string>>;
};

export type Parsed<T> =
  { readonly ok: true; readonly data: T } | { readonly ok: false; readonly error: SafeError };

export const SAFE_MESSAGES: Readonly<Record<SafeErrorCode, string>> = {
  invalid_input: "Some of what was sent is not valid.",
  unknown_fields: "The request has fields that are not allowed.",
  too_large: "The request is too large.",
  forbidden: "This request is not allowed.",
  not_found: "Not found.",
  rate_limited: "Too many attempts. Please wait and try again.",
  server_error: "Something went wrong. Please try again.",
};

const FIELD_MESSAGES: Readonly<Record<string, string>> = {
  invalid_type: "This is missing or of the wrong type.",
  too_big: "This is too long or too large.",
  too_small: "This is too short or too small.",
  invalid_format: "This is not in the right format.",
  invalid_value: "This is not one of the allowed values.",
};
const DEFAULT_FIELD_MESSAGE = "This is not valid.";
const FIELD_NAME = /^[A-Za-z_][A-Za-z0-9_]{0,63}$/;
const FORM_FIELD = "form";

export function safeError(
  code: SafeErrorCode,
  fields?: Readonly<Record<string, string>>,
): SafeError {
  const base = { code, message: SAFE_MESSAGES[code] };
  return fields === undefined ? base : { ...base, fields };
}

/** The field an issue is about, as the schema names it; never a name only the sender chose. */
function fieldOf(issue: z.core.$ZodIssue): string {
  const parts = issue.path.map((part) => (typeof part === "symbol" ? "" : String(part)));
  const named = parts.every((part) => FIELD_NAME.test(part) || /^\d{1,6}$/.test(part));
  return parts.length > 0 && named ? parts.join(".") : FORM_FIELD;
}

/** A Zod error as a safe error: unknown fields refused as a whole, others field by field. */
export function fromZodError(error: z.ZodError): SafeError {
  if (error.issues.some((issue) => issue.code === "unrecognized_keys")) {
    return safeError("unknown_fields");
  }
  const fields = new Map<string, string>();
  error.issues.forEach((issue) => {
    const field = fieldOf(issue);
    if (!fields.has(field)) fields.set(field, FIELD_MESSAGES[issue.code] ?? DEFAULT_FIELD_MESSAGE);
  });
  return safeError("invalid_input", Object.fromEntries(fields));
}
