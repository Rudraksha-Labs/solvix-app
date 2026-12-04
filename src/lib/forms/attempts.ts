import { z } from "zod";

/**
 * What a Student's pages send while taking a test (ticket 19; spec, Taking a test): the Test to
 * start, the Attempt, answers to save, and where a Listening recording is (ticket 25). Checked on the server; never trusted. Safe to import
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

/** The most parts a Listening Test has (a Module Mock has four), with room to spare. */
export const RECORDING_PARTS_MAX = 10;
/** The furthest second a place in one part may name: four hours, far beyond any recording. */
export const RECORDING_SECONDS_MAX = 4 * 60 * 60;

/**
 * Where a Listening recording is (ticket 25; story 103): its part (from 0), the second reached,
 * and whether that part has just ended.
 */
export const recordingInput = z.strictObject({
  attemptId: z.uuid(),
  part: z
    .number()
    .int()
    .min(0)
    .max(RECORDING_PARTS_MAX - 1),
  seconds: z.number().min(0).max(RECORDING_SECONDS_MAX),
  ended: z.boolean(),
});

export type RecordingInput = z.input<typeof recordingInput>;

export const testPageParams = z.strictObject({ testId: z.uuid() });
export const attemptPageParams = z.strictObject({ attemptId: z.uuid() });
