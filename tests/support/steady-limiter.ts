import { createRateLimiter, memoryRateLimitStore, type RateLimiter } from "@/lib/rate-limit";

/**
 * A rate limiter for tests whose clock stands still, in the middle of a 15-minute window. The real
 * limiter counts in fixed windows (:00, :15, :30, :45); a test that makes eleven tries in a few
 * seconds failed now and then when a window ended during it and the count began again.
 */
const STEADY_NOW = new Date("2026-12-19T10:07:30.000Z");

export function steadyLimiter(): RateLimiter {
  return createRateLimiter(memoryRateLimitStore(), () => STEADY_NOW);
}
