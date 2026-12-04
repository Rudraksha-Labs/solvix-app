import { eq } from "drizzle-orm";

import type { Database } from "@/lib/db";

import { markingPace } from "./tables";

/**
 * Pacing the calls to the AI Provider to the calls-a-minute Setting (ticket 31; spec, Writing
 * Marking): each call takes the next free slot, one after another, a minute divided by the calls
 * allowed apart. The slot is taken under a row lock, so two workers never take the same one.
 */

const MINUTE_MS = 60_000;

/** The time this call may start: now, or the next free slot when the last one was too recent. */
export async function takeSlot(db: Database, callsPerMinute: number, now: Date): Promise<Date> {
  return db.transaction(async (tx) => {
    await tx.insert(markingPace).values({ id: 1, nextAt: now }).onConflictDoNothing();
    const [row] = await tx.select().from(markingPace).where(eq(markingPace.id, 1)).for("update");
    const slot = new Date(Math.max(now.getTime(), row?.nextAt.getTime() ?? 0));
    const next = new Date(slot.getTime() + MINUTE_MS / callsPerMinute);
    await tx.update(markingPace).set({ nextAt: next }).where(eq(markingPace.id, 1));
    return slot;
  });
}
