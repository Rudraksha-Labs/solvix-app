import { z } from "zod";

import { list, problem, repeated, strict, text, type Misplaced } from "./fields";
import { GAP, TRUE_FALSE, YES_NO } from "./words";

/**
 * The parts of a question (README section 7, "Every question has"), the lists of choices it
 * points at, and the question of each kind. `source` is a paragraph letter in Reading and a time
 * in the recording in Listening; the passage or part checks which (`reading.ts`, `listening.ts`).
 */

const NUMBER = '"number" must be a whole number';
const NO_ANSWER = 'no accepted answer: "answers" must be a list with at least one answer in quotes';
const SOURCE =
  '"source" must be text: a paragraph letter ("C") or a time in the recording ("1:42")';

const answer = z.string({ error: NO_ANSWER }).refine((value) => value.trim() !== "", NO_ANSWER);

export type Choice = {
  readonly id: string;
  readonly text?: string | undefined;
  readonly whyNot?: string | undefined;
};

/** A list of choices, each with an id and its text (options, headings, a word list). */
export function choiceList(
  what: string,
  minimum: number,
  idLength: number,
  textRequired = true,
): z.ZodType<readonly Choice[]> {
  const item = strict({
    id: text("id", idLength),
    text: textRequired ? text("text", 2000) : text("text", 2000).optional(),
    whyNot: text("whyNot").optional(),
  });
  return list(item, minimum, `"${what}" must list at least ${String(minimum)}`).superRefine(
    (items, context) => {
      if (repeated(items.map((item) => item.id)).length > 0)
        problem(context, [], `two items in "${what}" have the same id`);
    },
  );
}

/** The fields every question has. */
const BASE = {
  number: z.number({ error: NUMBER }).int(NUMBER),
  answers: list(answer, 1, NO_ANSWER),
  explanation: text("explanation").optional(),
  source: z.string({ error: SOURCE }).optional(),
};

const NOT_OPTIONS = '"options" on a question belongs only to multiple_choice';
const NOT_WHY_NOT =
  '"whyNot" on a question belongs only to true_false_not_given, yes_no_not_given, matching_information and matching_features; for options put it on each wrong option';
const ELSEWHERE: Misplaced = { options: NOT_OPTIONS, whyNot: NOT_WHY_NOT };

/** Every field a question may have, whatever its type, as the checker names them. */
const QUESTION_FIELDS = [
  "number",
  "prompt",
  "options",
  "answers",
  "explanation",
  "whyNot",
  "source",
];

/** A question answered by picking or typing, with its prompt beside it. */
export const promptQuestion = strict(
  { ...BASE, prompt: text("prompt") },
  { misplaced: ELSEWHERE, allowed: QUESTION_FIELDS },
);

/**
 * Matching Information and Matching Features (7.5, 7.6; decision 188): `whyNot` maps a wrong
 * letter to why it is wrong. Which letters are offered is known only to the group or the
 * passage, so they check its keys (`group-rules.ts`, `reasonsFromIds`).
 */
export const letterQuestion = strict(
  {
    ...BASE,
    prompt: text("prompt"),
    whyNot: z.record(z.string(), text("whyNot"), { error: '"whyNot" must be a map' }).optional(),
  },
  { misplaced: { options: NOT_OPTIONS }, allowed: QUESTION_FIELDS },
);

/** Matching Headings (7.4): `source`, the paragraph's letter, is needed. */
export const headingQuestion = strict(
  {
    ...BASE,
    prompt: text("prompt"),
    source: z.string({
      error: '"source" is needed: the letter of the paragraph this question is about',
    }),
  },
  { misplaced: ELSEWHERE, allowed: QUESTION_FIELDS },
);

/** A multiple choice question (7.1, 7.3): its own options; the group says how many to choose. */
export const choiceQuestion = strict(
  { ...BASE, prompt: text("prompt"), options: choiceList("options", 3, 2) },
  { misplaced: { whyNot: NOT_WHY_NOT }, allowed: QUESTION_FIELDS },
);

function fixedQuestion(answers: readonly string[]) {
  const fixed = answers.join(", ");
  const reasonsWords = `"whyNot" must give, for a wrong choice (${fixed}), why it is wrong, as text`;
  const whyNot = z.record(z.string(), text("whyNot"), { error: reasonsWords });
  return strict(
    { ...BASE, prompt: text("prompt"), whyNot: whyNot.optional() },
    { misplaced: { options: NOT_OPTIONS }, allowed: QUESTION_FIELDS },
  ).superRefine((question, context) => {
    const [first] = question.answers;
    if (question.answers.length !== 1 || !answers.some((value) => value === first))
      problem(context, ["answers"], `the answer must be exactly one of ${fixed} (in capitals)`);
    const reasons = Object.keys(question.whyNot ?? {});
    if (!reasons.every((choice) => answers.includes(choice)))
      problem(context, ["whyNot"], reasonsWords);
    else if (first !== undefined && reasons.includes(first))
      problem(
        context,
        ["whyNot"],
        `"whyNot" gives a reason for "${first}", which is the correct answer`,
      );
  });
}

/** True / False / Not Given and Yes / No / Not Given (7.2). */
export const trueFalseQuestion = fixedQuestion(TRUE_FALSE);
export const yesNoQuestion = fixedQuestion(YES_NO);

/** Sentence Completion (7.8): the gap is four underscores, exactly once. */
export const sentenceQuestion = promptQuestion.superRefine((question, context) => {
  if (question.prompt.split(GAP).length !== 2)
    problem(
      context,
      ["prompt"],
      `the sentence must show its gap as four underscores, ${GAP}, exactly once`,
    );
});

function numberIn(input: unknown): string {
  const found =
    typeof input === "object" && input !== null && "number" in input ? input.number : null;
  return typeof found === "number" ? String(found) : "n";
}

function gapQuestion(type: string) {
  return strict(BASE, {
    misplaced: {
      ...ELSEWHERE,
      prompt: (input) =>
        `a ${type} question has no "prompt"; its gap is written as {${numberIn(input)}} in the group's text, table or steps`,
    },
    allowed: QUESTION_FIELDS,
  });
}

/** A question whose gap is written as {n} in the group's text, table or steps (7.9 to 7.11). */
export const summaryQuestion = gapQuestion("summary_completion");
export const tableQuestion = gapQuestion("table_completion");
export const flowChartQuestion = gapQuestion("flow_chart_completion");

export type PromptQuestion = z.infer<typeof promptQuestion>;
export type LetterQuestion = z.infer<typeof letterQuestion>;
export type ChoiceQuestion = z.infer<typeof choiceQuestion>;
export type FixedQuestion = z.infer<typeof trueFalseQuestion>;
export type GapQuestion = z.infer<typeof summaryQuestion>;
