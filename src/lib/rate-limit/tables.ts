import { integer, pgTable, primaryKey, text, timestamp } from "drizzle-orm/pg-core";

/** One row per limited key and window; the key is a hash, never an address or email. */
export const rateLimitCounters = pgTable(
  "rate_limit_counters",
  {
    key: text("key").notNull(),
    windowStart: timestamp("window_start", { withTimezone: true }).notNull(),
    count: integer("count").notNull(),
  },
  (table) => [primaryKey({ columns: [table.key, table.windowStart] })],
);
