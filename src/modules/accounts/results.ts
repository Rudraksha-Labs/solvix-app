import { APIError } from "better-auth/api";

import type { SlowDown } from "./limits";

/** What each Accounts call answers. A refusal never says whether an address has an account. */

export type SignUpResult =
  | { readonly ok: true; readonly email: string }
  | { readonly ok: false; readonly reason: "invalid" }
  | SlowDown;

export type CodeResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly reason: "wrong" | "expired" | "too-many" }
  | SlowDown;

export type LogInResult =
  { readonly ok: true } | { readonly ok: false; readonly reason: "no-match" } | SlowDown;

export type SendCodeResult = { readonly ok: true } | SlowDown;

export type ResetRequestResult =
  | { readonly ok: true; readonly email: string }
  | { readonly ok: false; readonly reason: "invalid" }
  | SlowDown;

export type ResetResult = CodeResult | { readonly ok: false; readonly reason: "invalid" };

const CODE_ERRORS: Readonly<Record<string, "expired" | "too-many">> = {
  OTP_EXPIRED: "expired",
  TOO_MANY_ATTEMPTS: "too-many",
};

/** The login library refused a code: say why in Solvix's words; anything else is thrown on. */
export function codeError(error: unknown): CodeResult {
  if (!(error instanceof APIError)) throw error;
  return { ok: false, reason: CODE_ERRORS[error.body?.code ?? ""] ?? "wrong" };
}
