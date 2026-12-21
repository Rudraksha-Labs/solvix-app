import { eq } from "drizzle-orm";

import type { Database } from "@/lib/db";
import { isChecking, timetableAfter } from "@/lib/forms/recording-place";

import { lengthsOf, openListening, type Own, type Refusal } from "./listening";
import { clockStart, HOLD_SECONDS, waitedSoFar } from "./listening-clock";
import type { AttemptRow } from "./rows";
import { attempts } from "./tables";

/**
 * Holding a part the browser would not start (decision 246): the page tells the server, which
 * lets the recording's clock wait at the part's start for the Student's press, a minute at most,
 * once for each part; the press lets it go.
 */

/** How late, by the clock, a part may still be held: the page tries for a few seconds first. */
const HOLD_LATE_SECONDS = 30;

export type HoldInput = Own & { readonly part: number };

export type HoldResult =
  | { readonly ok: true; readonly deadline: Date; readonly now: Date }
  | Refusal<"not_found" | "closed" | "not_started" | "unknown_part" | "not_due">;

/**
 * When the asked part started by the clock, if it may be held now: it is at most
 * `HOLD_LATE_SECONDS` in, or the part before is still in its checking time (the page's clock may
 * run a little ahead); null if not.
 */
function heldFrom(row: AttemptRow, lengths: readonly number[], input: HoldInput): Date | null {
  const since = (input.at.getTime() - clockStart(row, input.at).getTime()) / 1000;
  const { place } = timetableAfter(lengths, { part: 0, seconds: 0 }, since);
  if (place.part === input.part && place.seconds <= HOLD_LATE_SECONDS)
    return new Date(input.at.getTime() - place.seconds * 1000);
  const before = place.part === input.part - 1 && isChecking(lengths, place);
  return before ? input.at : null;
}

/** Whether a part may be held: started, not ended, nothing held now, and not held before. */
function mayHold(row: AttemptRow, part: number): boolean {
  const heldBefore = row.recordingHeldPart !== null && part <= row.recordingHeldPart;
  return row.recordingEndedAt === null && row.recordingHeldAt === null && !heldBefore;
}

/** When the held part started by the clock, or why it may not be held. */
function holdStart(
  row: AttemptRow,
  lengths: readonly number[],
  input: HoldInput,
): Date | "not_started" | "unknown_part" | "not_due" {
  if (row.recordingStartedAt === null) return "not_started";
  if (input.part >= lengths.length) return "unknown_part";
  return (mayHold(row, input.part) ? heldFrom(row, lengths, input) : null) ?? "not_due";
}

/**
 * A part the browser would not start waits at its start for the Student's press (decision 246):
 * the clock waits with it, a minute at most, once for each part. The deadline moves on by the
 * whole minute now, and comes back by what is not used when the press comes.
 */
export async function holdRecording(db: Database, input: HoldInput): Promise<HoldResult> {
  return db.transaction(async (tx): Promise<HoldResult> => {
    const found = await openListening(tx, input);
    if (!found.ok) return found;
    const { row } = found;
    const heldAt = holdStart(row, lengthsOf(found.test), input);
    if (!(heldAt instanceof Date)) return { ok: false, reason: heldAt };
    const deadline = new Date(row.deadline.getTime() + HOLD_SECONDS * 1000);
    await tx
      .update(attempts)
      .set({ recordingHeldAt: heldAt, recordingHeldPart: input.part, deadline })
      .where(eq(attempts.id, row.id));
    return { ok: true, deadline, now: input.at };
  });
}

/** The deadline once the wait is over: it keeps only as much of the minute as was used. */
function releasedDeadline(row: AttemptRow, at: Date): Date {
  const unused = HOLD_SECONDS - waitedSoFar(row, at);
  return new Date(row.deadline.getTime() - unused * 1000);
}

/**
 * The press after a held part (decision 246): the clock's start moves on by the wait, and the
 * deadline keeps only that much of the minute it was given. Nothing changes when nothing waits.
 */
export async function releaseRecording(db: Database, input: Own): Promise<HoldResult> {
  return db.transaction(async (tx): Promise<HoldResult> => {
    const found = await openListening(tx, input);
    if (!found.ok) return found;
    const { row } = found;
    if (row.recordingStartedAt === null) return { ok: false, reason: "not_started" };
    if (row.recordingHeldAt === null) return { ok: true, deadline: row.deadline, now: input.at };
    const deadline = releasedDeadline(row, input.at);
    await tx
      .update(attempts)
      .set({ recordingStartedAt: clockStart(row, input.at), recordingHeldAt: null, deadline })
      .where(eq(attempts.id, row.id));
    return { ok: true, deadline, now: input.at };
  });
}
