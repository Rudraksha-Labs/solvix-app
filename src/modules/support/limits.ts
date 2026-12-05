import type { TryLimit } from "@/lib/rate-limit";

/**
 * How many support tickets a Student may open before being slowed down (spec, Security: opening
 * support tickets is rate limited by address and by account). Security limits, not Settings: an
 * Admin does not tune them. Replies on an open ticket are not limited.
 */
const ONE_HOUR = 60 * 60;

export const SUPPORT_LIMITS = {
  openTicket: {
    name: "support-ticket",
    byAccount: { limit: 5, windowSeconds: ONE_HOUR },
    byAddress: { limit: 20, windowSeconds: ONE_HOUR },
  },
} as const satisfies Readonly<Record<string, TryLimit>>;
