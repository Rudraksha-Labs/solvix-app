"use server";

import {
  attemptInput,
  cancelInput,
  holdInput,
  recordingInput,
  saveAnswersInput,
  saveWritingInput,
} from "@/lib/forms/attempts";
import { getDatabase } from "@/lib/db";
import type { ActionContext } from "@/lib/entry/server";
import { errorFields } from "@/lib/logger";
import {
  cancelAttempt,
  type AnswerInput,
  holdRecording,
  releaseRecording,
  reportRecording,
  saveAnswers,
  startRecording,
  submitAttempt,
  type CancelResult,
  type RecordingPlace,
  type SubmitResult,
} from "@/modules/attempts";

import { queueMyMarking } from "../../../_server/marking";
import { defineStudentAction } from "../../../_server/student";

/**
 * Saving answers and submitting (ticket 19; stories 74, 75, 77 and 79). Student actions (same
 * origin, a strict schema, a logged-in Student) on the Student's own Attempt only: anyone else's
 * is "not found". Each save answers the deadline and the server's time, so the countdown follows
 * the server's clock (ADR 0004). Answers never appear in a log line.
 *
 * Listening (ticket 25; stories 98, 103, 104 and 108): starting the recording starts the timer;
 * the place in the recording is reported every few seconds and answered with the place kept, the
 * deadline and the server's time; a recording that could not be played before it ever started
 * cancels the Attempt and gives the allowance back.
 *
 * Writing (ticket 27; stories 115 and 116): each task's whole text is saved as the Student writes,
 * through the same Attempts module, by its own schema (longer text, line breaks kept). The log
 * says how many tasks were saved, never what was written.
 */

export type SaveShown =
  | { readonly ok: true; readonly deadline: number; readonly now: number }
  | {
      readonly ok: false;
      readonly reason: "not_found" | "closed" | "unknown_question" | "too_long";
    };

const NOT_FOUND = { ok: false, reason: "not_found" } as const;

type Saving = { readonly attemptId: string; readonly answers: readonly AnswerInput[] };

/** Saves through the Attempts module; the log line names the ids and counts, never a value. */
async function saved(
  input: Saving,
  studentId: string,
  log: (outcome: string) => void,
): Promise<SaveShown> {
  const result = await saveAnswers(getDatabase(), {
    studentId,
    attemptId: input.attemptId,
    answers: input.answers,
    at: new Date(),
  });
  log(result.ok ? "saved" : result.reason);
  if (!result.ok) return result;
  return { ok: true, deadline: result.deadline.getTime(), now: result.now.getTime() };
}

export const saveMyAnswers = defineStudentAction<typeof saveAnswersInput, SaveShown>(
  saveAnswersInput,
  NOT_FOUND,
  (input, { student, logger }) =>
    saved(input, student.id, (outcome) => {
      logger.info("answers saved", {
        attemptId: input.attemptId,
        count: input.answers.length,
        outcome,
      });
    }),
);

export const saveMyWriting = defineStudentAction<typeof saveWritingInput, SaveShown>(
  saveWritingInput,
  NOT_FOUND,
  (input, { student, logger }) =>
    saved(input, student.id, (outcome) => {
      logger.info("writing saved", {
        attemptId: input.attemptId,
        tasks: input.answers.length,
        outcome,
      });
    }),
);

/** After a submit, the Attempt's Markings are queued (ticket 31); a failure never undoes it. */
async function markingQueued(
  ask: { readonly studentId: string; readonly attemptId: string },
  { correlationId, logger }: ActionContext,
): Promise<void> {
  try {
    const queued = await queueMyMarking(ask, correlationId);
    if (queued > 0) logger.info("marking queued", { attemptId: ask.attemptId, queued });
  } catch (error) {
    logger.error("marking not queued", { attemptId: ask.attemptId, ...errorFields(error) });
  }
}

export const submitMyAttempt = defineStudentAction<typeof attemptInput, SubmitResult>(
  attemptInput,
  NOT_FOUND,
  async (input, context) => {
    const ask = { studentId: context.student.id, attemptId: input.attemptId };
    const result = await submitAttempt(getDatabase(), { ...ask, at: new Date() });
    context.logger.info("attempt submitted", {
      attemptId: input.attemptId,
      outcome: result.ok ? "submitted" : result.reason,
    });
    if (result.ok) await markingQueued(ask, context);
    return result;
  },
);

export type ClockShown =
  | { readonly ok: true; readonly deadline: number; readonly now: number }
  | { readonly ok: false; readonly reason: "not_found" | "closed" };

export const startMyRecording = defineStudentAction<typeof attemptInput, ClockShown>(
  attemptInput,
  NOT_FOUND,
  async (input, { student, logger }): Promise<ClockShown> => {
    const result = await startRecording(getDatabase(), {
      studentId: student.id,
      attemptId: input.attemptId,
      at: new Date(),
    });
    logger.info("recording started", {
      attemptId: input.attemptId,
      outcome: result.ok ? "started" : result.reason,
    });
    if (!result.ok) return result;
    return { ok: true, deadline: result.deadline.getTime(), now: result.now.getTime() };
  },
);

export type PlaceShown =
  | {
      readonly ok: true;
      readonly place: RecordingPlace;
      readonly deadline: number;
      readonly now: number;
    }
  | {
      readonly ok: false;
      readonly reason: "not_found" | "closed" | "not_started" | "unknown_part";
    };

export const reportMyRecording = defineStudentAction<typeof recordingInput, PlaceShown>(
  recordingInput,
  NOT_FOUND,
  async (input, { student, logger }): Promise<PlaceShown> => {
    const result = await reportRecording(getDatabase(), {
      studentId: student.id,
      ...input,
      at: new Date(),
    });
    logger.debug("recording place", {
      attemptId: input.attemptId,
      part: input.part,
      ended: input.ended,
      outcome: result.ok ? "kept" : result.reason,
    });
    if (!result.ok) return result;
    const { place, deadline, now } = result;
    return { ok: true, place, deadline: deadline.getTime(), now: now.getTime() };
  },
);

export type HoldShown =
  | { readonly ok: true; readonly deadline: number; readonly now: number }
  | {
      readonly ok: false;
      readonly reason: "not_found" | "closed" | "not_started" | "unknown_part" | "not_due";
    };

/** A part the browser would not start waits at its start; the clock waits too (decision 246). */
export const holdMyRecording = defineStudentAction<typeof holdInput, HoldShown>(
  holdInput,
  NOT_FOUND,
  async (input, { student, logger }): Promise<HoldShown> => {
    const result = await holdRecording(getDatabase(), {
      studentId: student.id,
      ...input,
      at: new Date(),
    });
    logger.info("recording held", {
      attemptId: input.attemptId,
      part: input.part,
      outcome: result.ok ? "held" : result.reason,
    });
    if (!result.ok) return result;
    return { ok: true, deadline: result.deadline.getTime(), now: result.now.getTime() };
  },
);

/** The press after a held part: the clock goes on (decision 246). */
export const releaseMyRecording = defineStudentAction<typeof attemptInput, HoldShown>(
  attemptInput,
  NOT_FOUND,
  async (input, { student, logger }): Promise<HoldShown> => {
    const result = await releaseRecording(getDatabase(), {
      studentId: student.id,
      attemptId: input.attemptId,
      at: new Date(),
    });
    logger.info("recording released", {
      attemptId: input.attemptId,
      outcome: result.ok ? "released" : result.reason,
    });
    if (!result.ok) return result;
    return { ok: true, deadline: result.deadline.getTime(), now: result.now.getTime() };
  },
);

export const cancelMyAttempt = defineStudentAction<typeof cancelInput, CancelResult>(
  cancelInput,
  NOT_FOUND,
  async (input, { student, logger }) => {
    const result = await cancelAttempt(getDatabase(), {
      studentId: student.id,
      attemptId: input.attemptId,
      lost: input.lost,
      at: new Date(),
    });
    logger.info("attempt cancelled", {
      attemptId: input.attemptId,
      why: input.lost === true ? "connection lost" : "recording could not be played",
      outcome: result.ok ? "cancelled" : result.reason,
    });
    return result;
  },
);
