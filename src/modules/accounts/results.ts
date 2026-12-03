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
  | { readonly ok: true; readonly role: "student" | "admin" }
  | { readonly ok: false; readonly reason: "no-match" }
  | SlowDown;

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

/** Every Admin call answers this to anyone who is not an active Admin (story 178). */
export type AdminNotFound = { readonly ok: false; readonly reason: "not-found" };

export type InviteResult =
  | { readonly ok: true; readonly email: string }
  | { readonly ok: false; readonly reason: "invalid" | "taken" }
  | AdminNotFound;

/** Sending an invite's code again, or cancelling it. */
export type InviteChangeResult =
  { readonly ok: true; readonly email: string } | AdminNotFound | SlowDown;

export type JoinResult =
  | { readonly ok: true }
  | {
      readonly ok: false;
      readonly reason: "invalid" | "wrong" | "expired" | "too-many" | "taken";
    }
  | SlowDown;

/** Deactivating or reactivating an Admin. */
export type AdminChangeResult =
  | { readonly ok: true; readonly name: string }
  | { readonly ok: false; readonly reason: "not-found" | "yourself" | "last-active" };
