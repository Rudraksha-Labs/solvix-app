import { z } from "zod";

/**
 * What a Student's pages send while taking a test (ticket 19; spec, Taking a test): the Test to
 * start, the Attempt, and answers to save. Checked on the server; never trusted. Safe to import
 * in the browser.
 */

/** The longest answer kept: a gap's few words or an option's letter, with room to spare. */
export const ANSWER_MAX = 200;
/** The highest question number a Test may use. */
export const QUESTION_NUMBER_MAX = 200;
/** The most answers one save may carry (the answers kept while offline). */
export const ANSWERS_PER_SAVE = 100;

/** No control characters in an answer; anything else is kept as plain text. */
const NO_CONTROLS = /^[^\p{Cc}]*$/u;

export const startTestInput = z.strictObject({ testId: z.uuid() });

export const attemptInput = z.strictObject({ attemptId: z.uuid() });

const answer = z.strictObject({
  number: z.number().int().min(1).max(QUESTION_NUMBER_MAX),
  /** An empty answer clears the question. */
  value: z.string().max(ANSWER_MAX).regex(NO_CONTROLS),
});

export const saveAnswersInput = z.strictObject({
  attemptId: z.uuid(),
  answers: z
    .array(answer)
    .min(1)
    .max(ANSWERS_PER_SAVE)
    .refine(
      (list) => new Set(list.map((item) => item.number)).size === list.length,
      "Each question once.",
    ),
});

export type SaveAnswersInput = z.input<typeof saveAnswersInput>;

export const testPageParams = z.strictObject({ testId: z.uuid() });
export const attemptPageParams = z.strictObject({ attemptId: z.uuid() });
