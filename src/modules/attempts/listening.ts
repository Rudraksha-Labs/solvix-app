import { eq } from "drizzle-orm";

import type { Database, Transaction } from "@/lib/db";
import { LISTENING_CHECK_MINUTES, type ListeningTest } from "@/lib/test-format";
import { returnAllowance } from "@/modules/entitlements";
import { unstartVersion } from "@/modules/question-bank";

import { ownAttempt, pastGrace, type AttemptRow } from "./rows";
import { versionOf } from "./running";
import { attempts } from "./tables";

/**
 * A Listening Attempt's recording (ticket 25; stories 97 to 104 and 108; ADR 0004 and 0005). The
 * Attempt starts when the Student confirms, which uses the allowance; the timer starts only when
 * they press "Start the recording" after the sound check, and covers the recording and the
 * checking time. Until then the Attempt waits at most `SOUND_CHECK_MS`, after which the clock
 * submits it. The browser reports the place in the recording every few seconds; the server keeps
 * the furthest place, never earlier and never ahead of the time since the start, so a reload
 * carries on from it. When the last part ends, the deadline comes forward to the checking time.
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

type Own = { readonly studentId: string; readonly attemptId: string; readonly at: Date };

type Refusal<R extends string> = { readonly ok: false; readonly reason: R };

type Found =
  | { readonly ok: true; readonly row: AttemptRow; readonly test: ListeningTest }
  | Refusal<"not_found" | "closed">;

/** The Student's own Listening Attempt, locked, while it is still open. */
async function openListening(tx: Transaction, input: Own): Promise<Found> {
  const row = await ownAttempt(tx, input.studentId, input.attemptId, true);
  if (row?.module !== "listening") return { ok: false, reason: "not_found" };
  if (row.submittedAt !== null || pastGrace(row, input.at)) return { ok: false, reason: "closed" };
  const test = await versionOf(tx, row);
  if (test.module !== "listening") throw new Error("A Listening Attempt's Test is not Listening.");
  return { ok: true, row, test };
}

export function recordingState(row: AttemptRow): RecordingState {
  const place =
    row.recordingPart === null || row.recordingSeconds === null
      ? null
      : { part: row.recordingPart, seconds: row.recordingSeconds };
  return { started: row.recordingStartedAt !== null, place, ended: row.recordingEndedAt !== null };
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

/** The deadline once the last part has ended: the checking time, never more than was left. */
function checkingDeadline(row: AttemptRow, test: ListeningTest, at: Date): Date {
  const checking = LISTENING_CHECK_MINUTES[test.kind] * 60 * 1000;
  const ends = (row.recordingEndedAt ?? at).getTime() + checking;
  return new Date(Math.min(row.deadline.getTime(), ends));
}

type Kept = Extract<ReportResult, { ok: true }>;

async function keepPlace(
  tx: Transaction,
  input: ReportInput,
  row: AttemptRow,
  test: ListeningTest,
): Promise<Kept> {
  const startedAt = row.recordingStartedAt ?? input.at;
  const place = furthest(recordingState(row).place, heardPlace(input, startedAt));
  const last = input.ended && input.part === test.listening.parts.length - 1;
  const deadline = last ? checkingDeadline(row, test, input.at) : row.deadline;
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
 * the recording has started.
 */
export async function cancelAttempt(db: Database, input: Own): Promise<CancelResult> {
  return db.transaction(async (tx): Promise<CancelResult> => {
    const found = await openListening(tx, input);
    if (!found.ok) return found;
    const { row } = found;
    if (row.recordingStartedAt !== null) return { ok: false, reason: "started" };
    await tx.delete(attempts).where(eq(attempts.id, row.id));
    await returnAllowance(tx, row.id);
    await unstartVersion(tx, row.versionId);
    return { ok: true };
  });
}
