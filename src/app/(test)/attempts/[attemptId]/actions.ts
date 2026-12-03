"use server";

import { attemptInput, saveAnswersInput } from "@/lib/forms/attempts";
import { getDatabase } from "@/lib/db";
import { saveAnswers, submitAttempt, type SubmitResult } from "@/modules/attempts";

import { defineStudentAction } from "../../../_server/student";

/**
 * Saving answers and submitting (ticket 19; stories 74, 75, 77 and 79). Student actions (same
 * origin, a strict schema, a logged-in Student) on the Student's own Attempt only: anyone else's
 * is "not found". Each save answers the deadline and the server's time, so the countdown follows
 * the server's clock (ADR 0004). Answers never appear in a log line.
 */

export type SaveShown =
  | { readonly ok: true; readonly deadline: number; readonly now: number }
  | { readonly ok: false; readonly reason: "not_found" | "closed" | "unknown_question" };

const NOT_FOUND = { ok: false, reason: "not_found" } as const;

export const saveMyAnswers = defineStudentAction<typeof saveAnswersInput, SaveShown>(
  saveAnswersInput,
  NOT_FOUND,
  async (input, { student, logger }): Promise<SaveShown> => {
    const result = await saveAnswers(getDatabase(), {
      studentId: student.id,
      attemptId: input.attemptId,
      answers: input.answers,
      at: new Date(),
    });
    logger.info("answers saved", {
      attemptId: input.attemptId,
      count: input.answers.length,
      outcome: result.ok ? "saved" : result.reason,
    });
    if (!result.ok) return result;
    return { ok: true, deadline: result.deadline.getTime(), now: result.now.getTime() };
  },
);

export const submitMyAttempt = defineStudentAction<typeof attemptInput, SubmitResult>(
  attemptInput,
  NOT_FOUND,
  async (input, { student, logger }) => {
    const result = await submitAttempt(getDatabase(), {
      studentId: student.id,
      attemptId: input.attemptId,
      at: new Date(),
    });
    logger.info("attempt submitted", {
      attemptId: input.attemptId,
      outcome: result.ok ? "submitted" : result.reason,
    });
    return result;
  },
);
