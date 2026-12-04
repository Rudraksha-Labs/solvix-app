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
