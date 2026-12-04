import dictionary from "./dictionary.json";

/**
 * Spelling against a dictionary (ticket 31; spec, Writing Marking): a word is misspelt when it is
 * not in the dictionary (SCOWL, see DICTIONARY-LICENSE.md), nor its American form by the fixed
 * British spelling rules below, nor a short form ("don't"). Numbers and words in capitals only
 * ("UK", "GDP") are not checked. Pure.
 */

const TOKEN = /[\p{L}\p{M}\p{N}'’]+/gu;
const EDGE_APOSTROPHES = /^['’]+|['’]+$/g;
const SHOWN = 10;
const SHORT_ACRONYM = 6;

let known: ReadonlySet<string> | undefined;

function dictionaryWords(): ReadonlySet<string> {
  known ??= new Set(dictionary.words.split(" "));
  return known;
}

/** British spellings and the American form the dictionary holds (Solvix's own rules). */
const BRITISH: readonly (readonly [RegExp, string])[] = [
  [/our(s|ed|ing|ite|ites|able|ful|less)?$/, "or$1"],
  [/is(e|es|ed|ing|ation|ations|er|ers)$/, "iz$1"],
  [/ys(e|es|ed|ing)$/, "yz$1"],
  [/tre(s?)$/, "ter$1"],
  [/ogue(s?)$/, "og$1"],
  [/ll(ed|ing|er|ers)$/, "l$1"],
  [/ence(s?)$/, "ense$1"],
  [/amme(s?)$/, "am$1"],
];

const CONTRACTION = /(?:n't|'s|'re|'ve|'ll|'d|'m)$/;
const CONTRACTED_STEMS = new Set(["ca", "wo", "sha"]);

function inDictionary(word: string): boolean {
  const words = dictionaryWords();
  if (words.has(word)) return true;
  return BRITISH.some(([pattern, american]) => {
    const changed = word.replace(pattern, american);
    return changed !== word && words.has(changed);
  });
}

function spelt(token: string): boolean {
  const word = token.toLowerCase().replace(/’/g, "'");
  if (!word.includes("'")) return inDictionary(word);
  const stem = word.replace(CONTRACTION, "");
  return stem !== word && (CONTRACTED_STEMS.has(stem) || inDictionary(stem));
}

function checked(token: string): boolean {
  if (/\p{N}/u.test(token)) return false;
  return !(token.length < SHORT_ACRONYM && token === token.toUpperCase() && token.length > 1);
}

export type SpellingMistakes = {
  /** Every misspelt word, counted each time it is written. */
  readonly count: number;
  /** The misspelt words, each once, in the order first found; ten at most. */
  readonly words: readonly string[];
};

export function spellingMistakes(text: string): SpellingMistakes {
  const tokens = (text.match(TOKEN) ?? []).map((token) => token.replace(EDGE_APOSTROPHES, ""));
  const wrong = tokens.filter((token) => token !== "" && checked(token) && !spelt(token));
  const words = [...new Set(wrong.map((token) => token.toLowerCase()))];
  return { count: wrong.length, words: words.slice(0, SHOWN) };
}
