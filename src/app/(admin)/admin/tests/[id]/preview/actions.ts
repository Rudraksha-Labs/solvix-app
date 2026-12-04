"use server";

import { getDatabase } from "@/lib/db";
import { previewForm, type PreviewAnswers } from "@/lib/forms/question-bank";
import { testForAdmin } from "@/modules/question-bank";
import { previewResult, type ReadingResult, type WritingResult } from "@/modules/results";

import { defineAdminAction } from "../../../../../_server/admin";

/**
 * Submitting an Admin's preview of a Test (ticket 29, story 225): the answers are marked against
 * the Test's newest version and the Result a Max Student would see comes back. Nothing is kept: no
 * Attempt, no answers, no allowance used. The log holds the Test's id and how many answers came,
 * never the answers.
 */

export type PreviewOutcome =
  | { readonly ok: true; readonly result: ReadingResult | WritingResult }
  | { readonly ok: false; readonly reason: "not_found" | "not_previewable" };

function answerMap(answers: PreviewAnswers["answers"]): Readonly<Record<number, string>> {
  return Object.fromEntries(answers.map((item) => [item.number, item.value]));
}

export const previewTestAction = defineAdminAction(
  previewForm,
  async ({ testId, answers, seconds }, { logger }): Promise<PreviewOutcome> => {
    const db = getDatabase();
    const test = await testForAdmin(db, testId);
    if (test === null) return { ok: false, reason: "not_found" };
    if (test.content.module !== answers.module) return { ok: false, reason: "not_previewable" };
    const submittedAt = new Date();
    const result = await previewResult(db, {
      ...{ testId, test: test.content, answers: answerMap(answers.answers) },
      ...{ startedAt: new Date(submittedAt.getTime() - seconds * 1000), submittedAt },
    });
    logger.info("test previewed", { testId, answers: answers.answers.length });
    return result === null ? { ok: false, reason: "not_previewable" } : { ok: true, result };
  },
);
