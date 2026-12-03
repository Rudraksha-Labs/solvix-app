import { checkTries, type RateLimiter, type TryLimit } from "@/lib/rate-limit";
import { clientAddress } from "@/lib/security/address";

import type { RequestContext } from "./cookies";

/**
 * How many tries Accounts allows before slowing someone down (story 14; spec, Security), by
 * network address and by account (the email typed). These are security limits, not Settings:
 * an Admin does not tune them. A refusal says how long to wait and nothing about the account.
 */

const FIFTEEN_MINUTES = 15 * 60;
const ONE_HOUR = 60 * 60;

export const ACCOUNT_LIMITS = {
  logIn: {
    name: "log-in",
    byAccount: { limit: 10, windowSeconds: FIFTEEN_MINUTES },
    byAddress: { limit: 30, windowSeconds: FIFTEEN_MINUTES },
  },
  signUp: {
    name: "sign-up",
    byAccount: { limit: 5, windowSeconds: ONE_HOUR },
    byAddress: { limit: 10, windowSeconds: ONE_HOUR },
  },
  /** Typing a code: the email confirmation and the password reset count together. */
  codeEntry: {
    name: "code-entry",
    byAccount: { limit: 10, windowSeconds: FIFTEEN_MINUTES },
    byAddress: { limit: 30, windowSeconds: FIFTEEN_MINUTES },
  },
  /** Sending a code: "Send the code again" and asking for a reset code count together. */
  codeSending: {
    name: "code-sending",
    byAccount: { limit: 5, windowSeconds: ONE_HOUR },
    byAddress: { limit: 20, windowSeconds: ONE_HOUR },
  },
  /** Typing the current password to change it in Settings (ticket 12), like logging in. */
  passwordChange: {
    name: "password-change",
    byAccount: { limit: 10, windowSeconds: FIFTEEN_MINUTES },
    byAddress: { limit: 30, windowSeconds: FIFTEEN_MINUTES },
  },
} as const satisfies Readonly<Record<string, TryLimit>>;

export type SlowDown = {
  readonly ok: false;
  readonly reason: "slow-down";
  readonly retryAfterSeconds: number;
};

/** Count this try; a SlowDown when it is one too many, otherwise null. */
export async function slowedDown(
  limiter: RateLimiter,
  limit: TryLimit,
  context: RequestContext,
  account: string,
): Promise<SlowDown | null> {
  const address = clientAddress(context.headers);
  const outcome = await checkTries(limiter, limit, { address, account });
  if (outcome.allowed) return null;
  return { ok: false, reason: "slow-down", retryAfterSeconds: outcome.retryAfterSeconds };
}
