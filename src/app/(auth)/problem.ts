/**
 * What a refused auth form tells the page (tickets 06 and 07): a named problem, or how long to
 * wait when there were too many tries. Never whether an address has an account.
 */
export type AuthProblem =
  | {
      readonly problem:
        "invalid" | "no-match" | "no-email" | "wrong" | "expired" | "too-many" | "taken";
    }
  | { readonly problem: "slow-down"; readonly retryAfterSeconds: number };

type Refusal = {
  readonly ok: false;
  readonly reason: AuthProblem["problem"];
  readonly retryAfterSeconds?: number;
};

/** Accounts' refusal as the page's problem. */
export function asProblem(result: Refusal): AuthProblem {
  if (result.reason === "slow-down")
    return { problem: "slow-down", retryAfterSeconds: result.retryAfterSeconds ?? 0 };
  return { problem: result.reason };
}
