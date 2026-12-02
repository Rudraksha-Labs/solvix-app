import { sql } from "drizzle-orm";

import type { Database } from "@/lib/db";

import type { RateLimitStore } from "./rate-limit";
import { rateLimitCounters } from "./tables";

/** The application's store: one atomic upsert per hit, so parallel requests count correctly. */
export function postgresRateLimitStore(db: Database): RateLimitStore {
  return {
    hit: async ({ key, windowStart }) => {
      const rows = await db
        .insert(rateLimitCounters)
        .values({ key, windowStart, count: 1 })
        .onConflictDoUpdate({
          target: [rateLimitCounters.key, rateLimitCounters.windowStart],
          set: { count: sql`${rateLimitCounters.count} + 1` },
        })
        .returning({ count: rateLimitCounters.count });
      return rows[0]?.count ?? 1;
    },
  };
}
