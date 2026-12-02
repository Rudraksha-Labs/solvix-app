import { pgTable, text, timestamp } from "drizzle-orm/pg-core";

/** When each worker last ran its heartbeat job; read by the health address (story 269). */
export const workerHeartbeats = pgTable("worker_heartbeats", {
  worker: text("worker").primaryKey(),
  lastRunAt: timestamp("last_run_at", { withTimezone: true }).notNull(),
});
