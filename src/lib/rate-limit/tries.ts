import type { RateLimiter, RateLimitRule } from "./rate-limit";

/**
 * The one shared way to slow down guessing (story 14; spec, Security): each kind of try is
 * limited by the network address it comes from and by the account it is for, so neither many
 * addresses against one account nor one address against many accounts gets far. Later tickets
 * (Partner Code checks, uploads, Premium Requests, support tickets) name their own TryLimit and
 * call checkTries the same way.
 */

export type TryWindow = { readonly limit: number; readonly windowSeconds: number };

export type TryLimit = {
  /** What is tried, e.g. "log-in"; each name is counted apart. */
  readonly name: string;
  readonly byAddress: TryWindow;
  readonly byAccount: TryWindow;
};

/** Who is trying: the network address, and the account when one is named (an email or an id). */
export type Trier = { readonly address: string; readonly account?: string | undefined };

export type TryOutcome =
  { readonly allowed: true } | { readonly allowed: false; readonly retryAfterSeconds: number };

function rule(limit: TryLimit, by: "address" | "account"): RateLimitRule {
  const window = by === "address" ? limit.byAddress : limit.byAccount;
  return { name: `${limit.name}-by-${by}`, ...window };
}

/** Count this try, and answer whether it may go ahead or how long to wait. */
export async function checkTries(
  limiter: RateLimiter,
  limit: TryLimit,
  trier: Trier,
): Promise<TryOutcome> {
  const checks = [limiter.check(rule(limit, "address"), trier.address)];
  if (trier.account !== undefined)
    checks.push(limiter.check(rule(limit, "account"), trier.account));
  const refused = (await Promise.all(checks)).filter((decision) => !decision.allowed);
  if (refused.length === 0) return { allowed: true };
  return {
    allowed: false,
    retryAfterSeconds: Math.max(...refused.map((decision) => decision.retryAfterSeconds)),
  };
}
