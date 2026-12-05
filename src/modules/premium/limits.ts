import type { TryLimit } from "@/lib/rate-limit";

/**
 * How many Premium Requests a Student may send before being slowed down (ticket 44; spec,
 * Security). Each request emails every Admin, so sending and cancelling over and over must not
 * flood them. Security limits, not Settings: an Admin does not tune them.
 */
const ONE_HOUR = 60 * 60;

export const PREMIUM_LIMITS = {
  sendRequest: {
    name: "premium-request",
    byAccount: { limit: 5, windowSeconds: ONE_HOUR },
    byAddress: { limit: 20, windowSeconds: ONE_HOUR },
  },
} as const satisfies Readonly<Record<string, TryLimit>>;
