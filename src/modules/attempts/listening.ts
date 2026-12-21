import { eq } from "drizzle-orm";

import type { Database, Transaction } from "@/lib/db";
import { CHECK_SECONDS, isChecking, timetableAfter } from "@/lib/forms/recording-place";
import { partStretches, type ListeningTest } from "@/lib/test-format";
import { returnAllowance } from "@/modules/entitlements";
import { unstartVersion } from "@/modules/question-bank";

import { clockStart } from "./listening-clock";
import { ownAttempt, pastGrace, type AttemptRow } from "./rows";
import { versionOf } from "./running";
import { attempts } from "./tables";

/**
 * A Listening Attempt's recording (ticket 25; stories 97 to 104 and 108; ADR 0004 and 0005). The
 * Attempt starts when the Student confirms, which uses the allowance; the timer starts only when
 * they press "Start the recording" after the sound check, and covers the recording and the
 * checking time. Until then the Attempt waits at most `SOUND_CHECK_MS`, after which the clock
 * submits it. The browser reports the place in the recording every few seconds; the server keeps
 * the furthest place, never earlier and never ahead of the time since the start. The recording
 * never stops once started (decision 209): a page opened again carries on from where the
 * recording is by the clock, not from where the page closed. Every part is followed by 30 seconds
 * of checking time (decision 215); when the last part ends, the deadline comes forward to the
 * end of its checking time.
 * A recording that could not be played before it ever started cancels the Attempt: it is
 * removed, the allowance and the Test's count are given back.
 */

/** How long a Listening Attempt waits for "Start the recording" (decision taken in ticket 25). */
export const SOUND_CHECK_MS = 15 * 60 * 1000;

export type RecordingPlace = { readonly part: number; readonly seconds: number };

/** Where the recording is, as a reopened page needs it. */
export type RecordingState = {
  readonly started: boolean;
  /** The furthest place reported; null before the recording starts. */
  readonly place: RecordingPlace | null;
  /** The last part has ended: the checking time is running. */
  readonly ended: boolean;
};

export type Own = { readonly studentId: string; readonly attemptId: string; readonly at: Date };

export type Refusal<R extends string> = { readonly ok: false; readonly reason: R };

type Found =
  | { readonly ok: true; readonly row: AttemptRow; readonly test: ListeningTest }
  | Refusal<"not_found" | "closed">;

/** The Student's own Listening Attempt, locked, while it is still open. */
export async function openListening(tx: Transaction, input: Own): Promise<Found> {
  const row = await ownAttempt(tx, input.studentId, input.attemptId, true);
  if (row?.module !== "listening") return { ok: false, reason: "not_found" };
  if (row.submittedAt !== null || pastGrace(row, input.at)) return { ok: false, reason: "closed" };
  const test = await versionOf(tx, row);
  if (test.module !== "listening") throw new Error("A Listening Attempt's Test is not Listening.");
  return { ok: true, row, test };
}

/** The place the browser last reported, as kept. */
function keptPlace(row: AttemptRow): RecordingPlace | null {
  return row.recordingPart === null || row.recordingSeconds === null
    ? null
    : { part: row.recordingPart, seconds: row.recordingSeconds };
}

/** The Test's parts' lengths in seconds, and the time now: what the recording's clock needs. */
export type RecordingClock = { readonly test: ListeningTest; readonly at: Date };

export const lengthsOf = (test: ListeningTest): readonly number[] =>
  partStretches(test.listening).map((each) => each.to - each.from);

/** The place once the last part has ended: in its checking time, by the clock since its end. */
function afterTheEnd(lengths: readonly number[], endedAt: Date, at: Date): RecordingPlace {
  const part = Math.max(0, lengths.length - 1);
  const since = Math.max(0, (at.getTime() - endedAt.getTime()) / 1000);
  return { part, seconds: (lengths[part] ?? 0) + Math.min(CHECK_SECONDS, since) };
}

/** The place by the clock on the timetable, never earlier than the place reported. */
function placeByClock(row: AttemptRow, lengths: readonly number[], at: Date): RecordingPlace {
  const since = (at.getTime() - clockStart(row, at).getTime()) / 1000;
  const onTime = furthest(
    keptPlace(row),
    timetableAfter(lengths, { part: 0, seconds: 0 }, since).place,
  );
  const endedAt = row.recordingEndedAt;
  return endedAt === null ? onTime : furthest(onTime, afterTheEnd(lengths, endedAt, at));
}

/**
 * Where the recording is. With the clock (a page opened again), the place is where the recording
 * would be now on its timetable had it never stopped since it started (decisions 209 and 215):
 * each part, then its 30 seconds of checking time. Leaving the page is not a pause, and the part
 * missed is not played again. Never earlier than the place reported. `ended` once the last part
 * has ended.
 */
export function recordingState(row: AttemptRow, clock?: RecordingClock): RecordingState {
  const started = row.recordingStartedAt !== null;
  if (clock === undefined || !started)
    return { started, place: keptPlace(row), ended: row.recordingEndedAt !== null };
  const lengths = lengthsOf(clock.test);
  const place = placeByClock(row, lengths, clock.at);
  return { started, place, ended: place.part === lengths.length - 1 && isChecking(lengths, place) };
}

export type StartRecordingResult =
  | { readonly ok: true; readonly deadline: Date; readonly now: Date }
  | Refusal<"not_found" | "closed">;

/** "Start the recording" (story 98): the timer starts now, once; pressing again changes nothing. */
export async function startRecording(db: Database, input: Own): Promise<StartRecordingResult> {
  return db.transaction(async (tx): Promise<StartRecordingResult> => {
    const found = await openListening(tx, input);
    if (!found.ok) return found;
    const { row } = found;
    if (row.recordingStartedAt !== null) return { ok: true, deadline: row.deadline, now: input.at };
    if (input.at.getTime() >= row.deadline.getTime()) return { ok: false, reason: "closed" };
    const deadline = new Date(input.at.getTime() + row.seconds * 1000);
    await tx
      .update(attempts)
      .set({ recordingStartedAt: input.at, recordingPart: 0, recordingSeconds: 0, deadline })
      .where(eq(attempts.id, row.id));
    return { ok: true, deadline, now: input.at };
  });
}

export type ReportInput = Own & RecordingPlace & { readonly ended: boolean };

export type ReportResult =
  | {
      readonly ok: true;
      readonly place: RecordingPlace;
      readonly deadline: Date;
      readonly now: Date;
    }
  | Refusal<"not_found" | "closed" | "not_started" | "unknown_part">;

/** The later of two places in the recording. */
export function furthest(kept: RecordingPlace | null, heard: RecordingPlace): RecordingPlace {
  if (kept === null) return heard;
  if (heard.part !== kept.part) return heard.part > kept.part ? heard : kept;
  return heard.seconds > kept.seconds ? heard : kept;
}

/** A reported place, never ahead of the time since the recording started. */
function heardPlace(input: ReportInput, startedAt: Date): RecordingPlace {
  const since = Math.max(0, (input.at.getTime() - startedAt.getTime()) / 1000);
  return { part: input.part, seconds: Math.min(input.seconds, since) };
}

/** The deadline once the last part has ended: its checking time, never more than was left. */
function checkingDeadline(row: AttemptRow, at: Date): Date {
  const ends = (row.recordingEndedAt ?? at).getTime() + CHECK_SECONDS * 1000;
  return new Date(Math.min(row.deadline.getTime(), ends));
}

type Kept = Extract<ReportResult, { ok: true }>;

async function keepPlace(
  tx: Transaction,
  input: ReportInput,
  row: AttemptRow,
  test: ListeningTest,
): Promise<Kept> {
  const place = furthest(recordingState(row).place, heardPlace(input, clockStart(row, input.at)));
  const last = input.ended && input.part === test.listening.parts.length - 1;
  const deadline = last ? checkingDeadline(row, input.at) : row.deadline;
  const recordingEndedAt = last ? (row.recordingEndedAt ?? input.at) : row.recordingEndedAt;
  await tx
    .update(attempts)
    .set({ recordingPart: place.part, recordingSeconds: place.seconds, deadline, recordingEndedAt })
    .where(eq(attempts.id, row.id));
  return { ok: true, place, deadline, now: input.at };
}

/** The place the browser reports every few seconds, and the end of the last part (story 103). */
export async function reportRecording(db: Database, input: ReportInput): Promise<ReportResult> {
  return db.transaction(async (tx): Promise<ReportResult> => {
    const found = await openListening(tx, input);
    if (!found.ok) return found;
    const { row, test } = found;
    if (row.recordingStartedAt === null) return { ok: false, reason: "not_started" };
    if (input.part >= test.listening.parts.length) return { ok: false, reason: "unknown_part" };
    return keepPlace(tx, input, row, test);
  });
}

export type CancelResult = { readonly ok: true } | Refusal<"not_found" | "closed" | "started">;

/**
 * A recording that could not be played before it ever started (story 108): the Attempt is
 * removed with its answers, and the allowance and the Test's count are given back. Refused once
 * the recording has started, but for a lost connection (owner, 16 December 2026, decision 224):
 * a recording held up for too long while it plays cancels the Attempt too, until its last part
 * has ended.
 */
export async function cancelAttempt(
  db: Database,
  input: Own & { readonly lost?: boolean | undefined },
): Promise<CancelResult> {
  return db.transaction(async (tx): Promise<CancelResult> => {
    const found = await openListening(tx, input);
    if (!found.ok) return found;
    const { row } = found;
    const lost = input.lost === true && row.recordingEndedAt === null;
    if (row.recordingStartedAt !== null && !lost) return { ok: false, reason: "started" };
    await tx.delete(attempts).where(eq(attempts.id, row.id));
    await returnAllowance(tx, row.id);
    await unstartVersion(tx, row.versionId);
    return { ok: true };
  });
}
