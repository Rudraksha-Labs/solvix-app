import { createHash } from "node:crypto";

/**
 * A fixed-window rate limit (spec, Security: login, sign-up, codes, password reset and support
 * tickets are limited by address and by account). Where the counts are kept is a port: in
 * PostgreSQL for the application, which keeps no state in memory (ADR 0002), or in memory for
 * tests. Keys are hashed, so no address or email is stored.
 */

export type RateLimitRule = {
  /** What is limited, e.g. "login-by-address". */
  readonly name: string;
  readonly limit: number;
  readonly windowSeconds: number;
};

export type RateLimitDecision = {
  readonly allowed: boolean;
  readonly remaining: number;
  /** Seconds until the window starts again; 0 when allowed. */
  readonly retryAfterSeconds: number;
};

export type RateLimitHit = { readonly key: string; readonly windowStart: Date };

/** The port: count one more hit in this window and answer the count so far. */
export type RateLimitStore = { readonly hit: (hit: RateLimitHit) => Promise<number> };

export type RateLimiter = {
  readonly check: (rule: RateLimitRule, subject: string) => Promise<RateLimitDecision>;
};

const MS_PER_SECOND = 1000;

export function hashKey(rule: RateLimitRule, subject: string): string {
  return createHash("sha256").update(`${rule.name}\u0000${subject}`).digest("hex");
}

function windowOf(rule: RateLimitRule, now: Date): { start: Date; endsInSeconds: number } {
  const windowMs = rule.windowSeconds * MS_PER_SECOND;
  const startMs = Math.floor(now.getTime() / windowMs) * windowMs;
  return {
    start: new Date(startMs),
    endsInSeconds: Math.ceil((startMs + windowMs - now.getTime()) / MS_PER_SECOND),
  };
}

export function createRateLimiter(
  store: RateLimitStore,
  clock: () => Date = () => new Date(),
): RateLimiter {
  return {
    check: async (rule, subject) => {
      const window = windowOf(rule, clock());
      const count = await store.hit({ key: hashKey(rule, subject), windowStart: window.start });
      const allowed = count <= rule.limit;
      return {
        allowed,
        remaining: Math.max(0, rule.limit - count),
        retryAfterSeconds: allowed ? 0 : window.endsInSeconds,
      };
    },
  };
}

/** Counts kept in this process only: for tests and tools, never the running application. */
export function memoryRateLimitStore(): RateLimitStore {
  const counts = new Map<string, number>();
  return {
    hit: ({ key, windowStart }) => {
      const id = `${key}@${windowStart.toISOString()}`;
      const count = (counts.get(id) ?? 0) + 1;
      counts.set(id, count);
      return Promise.resolve(count);
    },
  };
}
