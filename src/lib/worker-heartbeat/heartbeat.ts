import { eq } from "drizzle-orm";

import type { Database } from "@/lib/db";

import { workerHeartbeats } from "./tables";

/** The one worker of Release 1. */
export const MAIN_WORKER = "main";

export async function recordWorkerRun(
  db: Database,
  at: Date,
  worker: string = MAIN_WORKER,
): Promise<void> {
  await db
    .insert(workerHeartbeats)
    .values({ worker, lastRunAt: at })
    .onConflictDoUpdate({ target: workerHeartbeats.worker, set: { lastRunAt: at } });
}

/** When the worker last ran, or null if it never has. */
export async function lastWorkerRun(
  db: Database,
  worker: string = MAIN_WORKER,
): Promise<Date | null> {
  const rows = await db
    .select({ lastRunAt: workerHeartbeats.lastRunAt })
    .from(workerHeartbeats)
    .where(eq(workerHeartbeats.worker, worker));
  return rows[0]?.lastRunAt ?? null;
}
