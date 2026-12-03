"use server";

import { startTestInput } from "@/lib/forms/attempts";
import { getDatabase } from "@/lib/db";
import { mayStartTests } from "@/modules/accounts";
import { startAttempt, type StartResult } from "@/modules/attempts";

import { defineStudentAction } from "../../../_server/student";

/**
 * Starting a test (ticket 19; stories 6, 71, 72 and 80): only when the Student presses "Start
 * the test" in the confirmation. A Student action (same origin, a strict schema, a logged-in
 * Student); a visitor or an Admin gets "not found". The server decides everything: the Test,
 * the allowance, the Attempt in progress and the clock. The log line has the Test's id and the
 * outcome only.
 */

export type StartShown = StartResult | { readonly ok: false; readonly reason: "confirm-email" };

const REFUSED: StartShown = { ok: false, reason: "not_found" };

export const startTest = defineStudentAction<typeof startTestInput, StartShown>(
  startTestInput,
  REFUSED,
  async (input, { student, logger }): Promise<StartShown> => {
    if (!mayStartTests(student).ok) {
      logger.info("test start refused", { testId: input.testId, outcome: "confirm-email" });
      return { ok: false, reason: "confirm-email" };
    }
    const at = new Date();
    const result = await startAttempt(getDatabase(), {
      studentId: student.id,
      testId: input.testId,
      at,
    });
    logger.info("test start", {
      testId: input.testId,
      outcome: result.ok ? "started" : result.reason,
      ...(result.ok ? { attemptId: result.attemptId } : {}),
    });
    return result;
  },
);
