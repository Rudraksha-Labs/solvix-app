import type { TryLimit } from "@/lib/rate-limit";

/**
 * How many Partner Codes a Student may try before being slowed down (spec, Security: Partner Code
 * checks are rate limited by address and by account), so codes cannot be guessed. Security
 * limits, not Settings: an Admin does not tune them.
 */
const FIFTEEN_MINUTES = 15 * 60;

export const CONSULTANCY_LIMITS = {
  partnerCode: {
    name: "partner-code",
    byAccount: { limit: 10, windowSeconds: FIFTEEN_MINUTES },
    byAddress: { limit: 30, windowSeconds: FIFTEEN_MINUTES },
  },
} as const satisfies Readonly<Record<string, TryLimit>>;
