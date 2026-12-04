/**
 * Counted by code, never by AI (ticket 31; spec, Writing Marking): the paragraphs, sentences, word
 * variety and repeated words of a Writing answer. Pure; the same text always gives the same
 * counts.
 */

const WORD = /[\p{L}\p{M}\p{N}]+/gu;
const SENTENCE_END = /[.!?]+(?=\s|$)|\n\s*\n/u;
const LINE_BREAK = /\r?\n/;
/** A content word used this often or more is "repeated". */
const REPEATED_FROM = 4;
const REPEATED_SHOWN = 3;
const PER_CENT = 100;

/**
 * The short common words that carry grammar rather than content: never counted as repeated.
 * Solvix's own list.
 */
const COMMON = new Set(
  (
    "a an the and or but nor so yet for of to in on at by with from as into onto about over " +
    "under than then that this these those there here it its it's is are was were be been being " +
    "am do does did done have has had having i me my we us our you your he him his she her they " +
    "them their what which who whom whose when where why how not no can could will would shall " +
    "should may might must also very more most some any all each other such only just if because " +
    "while one two up out"
  ).split(" "),
);

/** Every word of the text, in lower case, in order. */
export function wordsOf(text: string): readonly string[] {
  return (text.toLowerCase().match(WORD) ?? []).map((word) => word);
}

export function countParagraphs(text: string): number {
  return text.split(LINE_BREAK).filter((line) => line.trim() !== "").length;
}

export function countSentences(text: string): number {
  return text.split(SENTENCE_END).filter((part) => wordsOf(part).length > 0).length;
}

/** The share of the words that are different, in whole per cent; 0 for no words. */
export function wordVariety(text: string): number {
  const words = wordsOf(text);
  if (words.length === 0) return 0;
  return Math.round((new Set(words).size / words.length) * PER_CENT);
}

export type RepeatedWord = { readonly word: string; readonly times: number };

function tally(words: readonly string[]): Map<string, number> {
  const times = new Map<string, number>();
  for (const word of words) {
    if (!COMMON.has(word)) times.set(word, (times.get(word) ?? 0) + 1);
  }
  return times;
}

/** The content words used most, four times or more, most used first (then a to z); three at most. */
export function repeatedWords(text: string): readonly RepeatedWord[] {
  return [...tally(wordsOf(text))]
    .filter(([, times]) => times >= REPEATED_FROM)
    .map(([word, times]) => ({ word, times }))
    .sort((a, b) => b.times - a.times || a.word.localeCompare(b.word))
    .slice(0, REPEATED_SHOWN);
}
