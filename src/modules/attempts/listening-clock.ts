import type { AttemptRow } from "./rows";

/**
 * The clock of a Listening recording that waits for a held part (decision 246): a part the
 * browser would not start waits at its start for the Student's press, and the recording's clock
 * waits with it, a minute at most. Used where the place by the clock is worked out.
 */

/** The longest the clock waits for a held part, in seconds (decision 246). */
export const HOLD_SECONDS = 60;

/** The seconds the clock has waited so far for the part held now; 0 when none is. */
export function waitedSoFar(row: AttemptRow, at: Date): number {
  if (row.recordingHeldAt === null) return 0;
  const waited = (at.getTime() - row.recordingHeldAt.getTime()) / 1000;
  return Math.min(HOLD_SECONDS, Math.max(0, waited));
}

/** When the recording started by the clock: the press, plus the wait for a part held now. */
export function clockStart(row: AttemptRow, at: Date): Date {
  const pressed = (row.recordingStartedAt ?? at).getTime();
  return new Date(pressed + waitedSoFar(row, at) * 1000);
}
