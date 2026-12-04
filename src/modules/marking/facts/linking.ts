import { wordsOf } from "./count";

/**
 * Linking words (ticket 31; spec, Writing Marking): how many of Solvix's own list of linking words
 * and phrases an answer uses, and how many different ones. Matched on whole words, in any case.
 * Very common joining words ("and", "so", "but") are not on the list: every answer has them.
 */
const LINKING = [
  "however",
  "moreover",
  "furthermore",
  "additionally",
  "in addition",
  "besides",
  "also",
  "therefore",
  "thus",
  "hence",
  "consequently",
  "as a result",
  "because of this",
  "for this reason",
  "for example",
  "for instance",
  "such as",
  "in particular",
  "on the other hand",
  "in contrast",
  "by contrast",
  "on the contrary",
  "whereas",
  "while",
  "although",
  "even though",
  "despite",
  "in spite of",
  "nevertheless",
  "nonetheless",
  "similarly",
  "likewise",
  "firstly",
  "secondly",
  "thirdly",
  "first of all",
  "finally",
  "lastly",
  "meanwhile",
  "afterwards",
  "subsequently",
  "overall",
  "in conclusion",
  "to conclude",
  "to sum up",
  "in summary",
  "in other words",
  "that is to say",
  "indeed",
  "in fact",
  "of course",
  "admittedly",
  "otherwise",
  "instead",
  "unless",
].map((phrase) => phrase.split(" "));

function startsAt(words: readonly string[], at: number, phrase: readonly string[]): boolean {
  return phrase.every((word, offset) => words[at + offset] === word);
}

/** Each linking phrase found, in order; a phrase inside a longer one found counts once. */
function found(words: readonly string[]): readonly string[] {
  const hits: string[] = [];
  let at = 0;
  while (at < words.length) {
    const phrase = LINKING.filter((item) => startsAt(words, at, item)).sort(
      (a, b) => b.length - a.length,
    )[0];
    if (phrase === undefined) at += 1;
    else {
      hits.push(phrase.join(" "));
      at += phrase.length;
    }
  }
  return hits;
}

export type LinkingWords = { readonly total: number; readonly different: number };

export function linkingWords(text: string): LinkingWords {
  const hits = found(wordsOf(text));
  return { total: hits.length, different: new Set(hits).size };
}
