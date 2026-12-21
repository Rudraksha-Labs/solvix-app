import { z } from "zod";

/**
 * What a Student's pages send while taking a test (ticket 19; spec, Taking a test): the Test to
 * start, the Attempt, answers to save, and where a Listening recording is (ticket 25). Checked on the server; never trusted. Safe to import
 * in the browser.
 */

/** The longest answer kept: a gap's few words or an option's letter, with room to spare. */
export const ANSWER_MAX = 200;
/**
 * The longest Writing answer kept for one task (ticket 27): about 3,000 words, far beyond what
 * an hour allows, so no Student is ever stopped mid-sentence.
 */
export const WRITING_MAX = 20_000;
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

/** A Writing task's text: plain text with its line breaks, and no other control characters. */
const ONLY_LINE_BREAKS = /^(?:[^\p{Cc}]|\n)*$/u;

/** The most tasks a Writing Test has (a Module Mock has two). */
export const WRITING_TASKS_MAX = 2;

const writtenTask = z.strictObject({
  /** The task's place in the Test, from 1. */
  number: z.number().int().min(1).max(WRITING_TASKS_MAX),
  /** An empty text clears the task. */
  value: z.string().max(WRITING_MAX).regex(ONLY_LINE_BREAKS),
});

/** Saving a Writing Attempt's tasks (ticket 27; story 116): each task's whole text. */
export const saveWritingInput = z.strictObject({
  attemptId: z.uuid(),
  answers: z
    .array(writtenTask)
    .min(1)
    .max(WRITING_TASKS_MAX)
    .refine(
      (list) => new Set(list.map((item) => item.number)).size === list.length,
      "Each task once.",
    ),
});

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

/** A part the browser would not start, waiting at its start for a press (decision 246). */
export const holdInput = recordingInput.pick({ attemptId: true, part: true });
export type HoldRecordingInput = z.input<typeof holdInput>;

export const testPageParams = z.strictObject({ testId: z.uuid() });
export const attemptPageParams = z.strictObject({ attemptId: z.uuid() });

/**
 * One answer as a running test sends it, for screens that check answers the same way outside an
 * Attempt (an Admin's preview of a Test, ticket 29): a question's answer, or a Writing task's text.
 */
export const ANSWER_SHAPES = { objective: answer, writing: writtenTask } as const;

/** Cancelling a Listening Attempt; `lost` says the connection held the recording up (decision 224). */
export const cancelInput = attemptInput.extend({ lost: z.boolean().optional() });
export type CancelInput = z.infer<typeof cancelInput>;
