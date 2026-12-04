/**
 * A Writing answer's words (ticket 27; story 111; spec, Taking a test): the count is the number of
 * runs of letters or digits, the same in the browser while the Student types and on the server
 * when Marking counts later (ticket 31). A letter's accents and marks stay with it. Pure.
 */

const RUN = /[\p{L}\p{M}\p{N}]+/gu;

export function countWords(text: string): number {
  return text.match(RUN)?.length ?? 0;
}

export type AgainstMinimum = {
  readonly met: boolean;
  /** Words still to write before the minimum; 0 once it is reached. */
  readonly toGo: number;
  /** How full the meter is, from 0 to 1. */
  readonly share: number;
};

/** Where a count stands against the task's minimum. */
export function wordsAgainstMinimum(words: number, minimum: number): AgainstMinimum {
  const toGo = Math.max(0, minimum - words);
  return { met: toGo === 0, toGo, share: minimum <= 0 ? 1 : Math.min(1, words / minimum) };
}

const SHARED_CRITERIA = [
  "Coherence and Cohesion",
  "Lexical Resource",
  "Grammatical Range and Accuracy",
] as const;

/**
 * The four Criteria a Writing task is marked on (spec, Marking): a task's `task` field (1 or 2)
 * says which set applies. The official headings, the same for every Test.
 */
export const WRITING_CRITERIA = {
  1: ["Task Achievement", ...SHARED_CRITERIA],
  2: ["Task Response", ...SHARED_CRITERIA],
} as const;
