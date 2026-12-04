import { countWords } from "@/lib/writing";

import {
  countParagraphs,
  countSentences,
  repeatedWords,
  wordVariety,
  type RepeatedWord,
} from "./count";
import { linkingWords, type LinkingWords } from "./linking";
import { spellingMistakes, type SpellingMistakes } from "./spelling";

/**
 * What code counts in a Writing answer (ticket 31; story 129; spec, Writing Marking): never the
 * AI. The facts are kept with the Marking and shown to Plus and Max under each Criterion.
 */

export { countParagraphs, countSentences, repeatedWords, wordVariety } from "./count";
export type { RepeatedWord } from "./count";
export { linkingWords } from "./linking";
export type { LinkingWords } from "./linking";
export { spellingMistakes } from "./spelling";
export type { SpellingMistakes } from "./spelling";

export type CountedFacts = {
  readonly words: number;
  /** The task's minimum, from the Test. */
  readonly minWords: number;
  readonly paragraphs: number;
  readonly sentences: number;
  /** The share of different words, in whole per cent. */
  readonly variety: number;
  readonly repeated: readonly RepeatedWord[];
  readonly linking: LinkingWords;
  readonly spelling: SpellingMistakes;
};

/** Fewer words than the task asks for (the under-length rule, in `bands`). */
export function underLength(words: number, minimum: number): boolean {
  return words < minimum;
}

export function countFacts(answer: string, minWords: number): CountedFacts {
  return {
    words: countWords(answer),
    minWords,
    paragraphs: countParagraphs(answer),
    sentences: countSentences(answer),
    variety: wordVariety(answer),
    repeated: repeatedWords(answer),
    linking: linkingWords(answer),
    spelling: spellingMistakes(answer),
  };
}
