/**
 * The fixed words and lists of the Standard Test Format, version 2
 * (`docs/solvix-test-format/README.md`; ADR 0009). Safe in the browser.
 */

export const FORMAT_VERSIONS = [1, 2] as const;

export const MODULES = ["reading", "listening", "writing", "speaking"] as const;
export type TestModule = (typeof MODULES)[number];

export const TEST_KINDS = ["express", "module"] as const;
export type TestKind = (typeof TEST_KINDS)[number];

/** README section 12: the Release Solvix is in, and so what it can show. */
export const CURRENT_RELEASE = 1;

/** README section 7: every Question Type, the Modules that may use it, and its Release. */
export const QUESTION_TYPES = {
  multiple_choice: { modules: ["reading", "listening"], release: 1 },
  true_false_not_given: { modules: ["reading", "listening"], release: 1 },
  yes_no_not_given: { modules: ["reading", "listening"], release: 1 },
  matching_headings: { modules: ["reading"], release: 1 },
  sentence_completion: { modules: ["reading", "listening"], release: 1 },
  summary_completion: { modules: ["reading", "listening"], release: 1 },
  matching_information: { modules: ["reading"], release: 1 },
  matching_features: { modules: ["reading", "listening"], release: 1 },
  matching_sentence_endings: { modules: ["reading"], release: 3 },
  table_completion: { modules: ["reading", "listening"], release: 1 },
  flow_chart_completion: { modules: ["reading", "listening"], release: 1 },
  diagram_label_completion: { modules: ["reading", "listening"], release: 1 },
  map_labelling: { modules: ["listening"], release: 1 },
  short_answer: { modules: ["reading", "listening"], release: 1 },
} as const satisfies Record<
  string,
  { readonly modules: readonly ("reading" | "listening")[]; readonly release: number }
>;

export type QuestionType = keyof typeof QUESTION_TYPES;
export const QUESTION_TYPE_IDS = Object.keys(QUESTION_TYPES).filter(
  (id): id is QuestionType => id in QUESTION_TYPES,
);

/** The Release that shows Speaking (README section 12) and the rest of section 7. */
export const SPEAKING_RELEASE = 2;
export const LATER_RELEASE = 3;

/** The Question Types named on screen (glossary: Question Type). */
export const QUESTION_TYPE_NAMES: Readonly<Record<QuestionType, string>> = {
  multiple_choice: "Multiple Choice",
  true_false_not_given: "True / False / Not Given",
  yes_no_not_given: "Yes / No / Not Given",
  matching_headings: "Matching Headings",
  sentence_completion: "Sentence Completion",
  summary_completion: "Summary Completion",
  matching_information: "Matching Information",
  matching_features: "Matching Features",
  matching_sentence_endings: "Matching Sentence Endings",
  table_completion: "Table Completion",
  flow_chart_completion: "Flow-chart Completion",
  diagram_label_completion: "Diagram Label Completion",
  map_labelling: "Map Labelling",
  short_answer: "Short Answer",
};

export const TRUE_FALSE = ["TRUE", "FALSE", "NOT GIVEN"] as const;
export const YES_NO = ["YES", "NO", "NOT GIVEN"] as const;

/** A gap in a sentence (7.8). */
export const GAP = "____";

/** A file name in a Test folder (README section 2). */
export const SAFE_FILE_NAME = /^[a-z0-9][a-z0-9._-]{0,99}$/;

export type MediaKind = "image" | "audio";

/** The file endings each kind of media may have (README section 3). */
export const MEDIA_ENDINGS: Readonly<Record<MediaKind, readonly string[]>> = {
  image: [".png", ".jpg", ".jpeg", ".webp"],
  audio: [".mp3", ".m4a"],
};

/** The words a Student could type: "(the) library" counts as "the library" (section 10). */
export function longestForm(answer: string): string {
  return answer.replace(/[()]/g, "");
}

/**
 * How many words a text has, as the checker counts them: words joined by one apostrophe or hyphen
 * ("well-known", "don't") count once.
 */
export function wordCount(text: string): number {
  return text
    .split(/[^\p{L}\p{N}'’-]+/u)
    .flatMap((chunk) => chunk.split(/['’-]{2,}/u))
    .filter((piece) => /[\p{L}\p{N}]/u.test(piece)).length;
}

/** "a, b and c" for a short list of names. */
export function joinWords(items: readonly string[], last = "and"): string {
  if (items.length < 2) return items.join("");
  return `${items.slice(0, -1).join(", ")} ${last} ${items.at(-1) ?? ""}`;
}

export function capitalised(word: string): string {
  return word.charAt(0).toUpperCase() + word.slice(1);
}
