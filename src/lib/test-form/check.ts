import { checkTest, publishProblems, type TestFile } from "@/lib/test-format";

import { groupRanges, questionTotal } from "./numbers";
import { MODULE_RULES } from "./shapes";
import { toTestFile } from "./to-format";
import type { Work } from "./work";

/**
 * What still stops the Test being published, as the form lists it (stories 216 and 226): first
 * what the format refuses, in the form's own words, then the publishing rules (README section
 * 11). Each problem keeps the place the format gives it ("Passage 2, group 1", "Question 7").
 */

/** The format's field names as the form's labels say them. */
const FIELDS: Readonly<Record<string, string>> = {
  title: "the title",
  minutes: "the length in minutes",
  checkMinutes: "the time to check answers",
  instruction: "the instruction",
  prompt: "the question",
  answers: "the accepted answers",
  text: "the text",
  modelAnswer: "the Model Answer",
  minWords: "the minimum words",
  source: "where the answer is found",
  explanation: "the explanation",
  image: "the image",
  wordLimit: "the word limit",
  headings: "the headings",
  options: "the options",
  optionsReusable: "whether a letter may be used again",
  whyNot: "why a wrong choice is wrong",
};

/** The format's longer sentences, said as the form would. */
const PLAIN: readonly (readonly [RegExp, string])[] = [
  [/^no accepted answer.*$/, "no accepted answer"],
  [/^"groups" must be a list.*$/, "add at least one question group"],
  [/^"questions" must be a list.*$/, "add at least one question"],
  [/^"paragraphs" must be a list.*$/, "add at least one paragraph"],
  [/^"source" is "", which is not a paragraph letter.*$/, "choose the paragraph"],
  [/^"source" is needed.*$/, "choose the paragraph"],
  [/^this question asks for 1 option.*$/, "choose the correct option"],
  [/^the answer must be exactly one of .*$/, "choose the correct answer"],
  [/^this question has exactly one answer: the id.*$/, "choose the correct answer"],
  [/^the answer ".*" is not one of the ids.*$/, "choose the correct answer"],
  [
    /^"whyNot" must give, for a wrong letter.*$/,
    "a reason is written for a letter that is not offered",
  ],
  [/^the audio file must be a file name$/, "choose the audio file"],
  [/^the image must be a file name$/, "upload the picture"],
  [/^the YouTube value must be.*$/, "paste the YouTube link and check it"],
  [/^"recording" must be exactly one of.*$/, "give the recording"],
];

/** A sentence of the format said as the form would, field names as their labels. */
function plainWords(said: string): string {
  const plain = PLAIN.find(([pattern]) => pattern.test(said));
  const words = plain === undefined ? said : plain[1];
  return words.replace(/"(\w+)"/g, (whole, key: string) => FIELDS[key] ?? whole);
}

/** One problem in the form's words: plainer sentences, and field names as their labels. */
export function formWords(problem: string): string {
  const colon = /^((?:Passage|Part|Task|Question) [^:]*): (.*)$/.exec(problem);
  const place = colon?.[1];
  const words = plainWords(colon?.[2] ?? problem);
  if (place !== undefined) return `${place}: ${words}`;
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export type WorkCheck =
  | { readonly complete: false; readonly problems: readonly string[] }
  | { readonly complete: true; readonly test: TestFile; readonly problems: readonly string[] };

/**
 * The work checked by the format, then by the publishing rules with the files the Test has.
 * `complete` means it is a whole value of the format, which is kept as the Test's content.
 */
export function checkWork(work: Work, present: ReadonlySet<string>): WorkCheck {
  const checked = checkTest(toTestFile(work));
  if (!checked.ok)
    return { complete: false, problems: [...new Set(checked.problems.map(formWords))] };
  return {
    complete: true,
    test: checked.test,
    problems: publishProblems(checked.test, present).map(formWords),
  };
}

export type WorkCount = {
  readonly words: string;
  /** How far along, from 0 to 1, against the rule of a Module Mock; null for an Express Mock. */
  readonly share: number | null;
};

const plural = (count: number, word: string): string =>
  `${String(count)} ${word}${count === 1 ? "" : "s"}`;

/** "27 of 40 questions", "1 of 2 tasks filled in": the count against the rule (story 216). */
export function workCount(work: Work): WorkCount {
  if (work.module === "writing") {
    const filled = work.tasks.filter(
      (task) => task.text.trim() !== "" && task.modelAnswer.trim() !== "" && task.minWords !== null,
    ).length;
    const share = work.tasks.length === 0 ? 0 : filled / work.tasks.length;
    return { words: `${String(filled)} of ${plural(work.tasks.length, "task")} filled in`, share };
  }
  const total = questionTotal(work);
  const rule = MODULE_RULES[work.module].questions;
  if (work.kind === "express") return { words: plural(total, "question"), share: null };
  return {
    words: `${String(total)} of ${plural(rule, "question")}`,
    share: Math.min(1, total / rule),
  };
}

/** Which passage, part or task (from 0) a problem is about; null for the Test's details. */
export function problemSection(work: Work, problem: string): number | null {
  const section = /^(?:Passage|Part|Task) (\d+)/.exec(problem)?.[1];
  if (section !== undefined) return Number(section) - 1;
  const question = /^Question (\d+)/.exec(problem)?.[1];
  if (question === undefined) return null;
  const found = groupRanges(work).findIndex((ranges) =>
    ranges.some((range) => Number(question) >= range.from && Number(question) <= range.to),
  );
  return found === -1 ? null : found;
}
