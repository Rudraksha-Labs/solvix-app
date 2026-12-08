import type { z } from "zod";

import { problem } from "./fields";
import type { Choice } from "./questions";
import { longestForm, wordCount } from "./words";

/**
 * The rules inside one question group that tie its questions to the group (README section 7):
 * answers that must be ids from a list, word limits, word lists, "choose" and gaps.
 */

type Question = { readonly answers: readonly string[] };
type Questions = readonly Question[];

type Path = readonly (string | number)[];

const at = (index: number, field: string, prefix: Path = []): (string | number)[] => [
  ...prefix,
  "questions",
  index,
  field,
];
const idsOf = (choices: readonly Choice[]): string[] => choices.map((choice) => choice.id);

/** Each question has one answer, the id of an item of the list (7.4 to 7.7, 7.14). */
export function answersFromIds(
  questions: Questions,
  ids: readonly string[],
  context: z.RefinementCtx,
  prefix: Path = [],
): void {
  questions.forEach((question, index) => {
    const [first] = question.answers;
    if (question.answers.length !== 1 || first === undefined)
      problem(
        context,
        at(index, "answers", prefix),
        "this question has exactly one answer: the id of the right item",
      );
    else if (!ids.includes(first))
      problem(
        context,
        at(index, "answers", prefix),
        `the answer "${first}" is not one of the ids (${ids.join(", ")})`,
      );
  });
}

/**
 * A reason for each wrong letter (7.5, 7.6; decision 188): only letters offered, never the right
 * one. Said as the checker says it.
 */
export function reasonsFromIds(
  questions: readonly (Question & {
    readonly whyNot?: Readonly<Record<string, string>> | undefined;
  })[],
  ids: readonly string[],
  context: z.RefinementCtx,
  prefix: Path = [],
): void {
  questions.forEach((question, index) => {
    const reasons = Object.keys(question.whyNot ?? {});
    const [first] = question.answers;
    if (!reasons.every((letter) => ids.includes(letter)))
      problem(
        context,
        at(index, "whyNot", prefix),
        `"whyNot" must give, for a wrong letter (${ids.join(", ")}), why it is wrong, as text`,
      );
    else if (first !== undefined && reasons.includes(first))
      problem(
        context,
        at(index, "whyNot", prefix),
        `"whyNot" gives a reason for "${first}", which is the correct answer`,
      );
  });
}

/** Matching Headings and sentence endings have more items than questions (7.4, 7.7). */
export function moreItemsThanQuestions(
  items: readonly Choice[],
  questions: Questions,
  what: "headings" | "endings",
  context: z.RefinementCtx,
): void {
  if (items.length <= questions.length)
    problem(
      context,
      [],
      `there must be more ${what} than questions (${String(items.length)} for ${String(questions.length)})`,
    );
}

type Typed = {
  readonly wordLimit?: number | undefined;
  readonly wordList?: readonly Choice[] | undefined;
  readonly questions: Questions;
};

function answersWithin(group: Typed, limit: number, context: z.RefinementCtx): void {
  group.questions.forEach((question, index) => {
    question.answers
      .filter((value) => wordCount(longestForm(value)) > limit)
      .forEach((value) => {
        problem(
          context,
          at(index, "answers"),
          `the accepted answer "${value}" is longer than the word limit of ${String(limit)}`,
        );
      });
  });
}

function answersFromWordList(
  group: Typed,
  list: readonly Choice[],
  context: z.RefinementCtx,
): void {
  const ids = idsOf(list);
  group.questions.forEach((question, index) => {
    question.answers
      .filter((value) => !ids.includes(value))
      .forEach((value) => {
        problem(
          context,
          at(index, "answers"),
          `the answer "${value}" is not one of the word list's ids (${ids.join(", ")})`,
        );
      });
  });
}

/** A group where Students type words: a word limit, or a word list to choose from (7.8 to 7.15). */
export function wordRules(group: Typed, context: z.RefinementCtx): void {
  if (group.wordList !== undefined) {
    if (group.wordLimit !== undefined)
      problem(
        context,
        ["wordLimit"],
        'a group with a "wordList" has no "wordLimit": its answers are letters from the list',
      );
    answersFromWordList(group, group.wordList, context);
    return;
  }
  if (group.wordLimit === undefined) {
    problem(
      context,
      ["wordLimit"],
      '"wordLimit" is needed: a whole number from 1 to 5 (or give a "wordList" to choose from)',
    );
    return;
  }
  answersWithin(group, group.wordLimit, context);
}

type ChoiceGroup = {
  readonly choose?: number | undefined;
  readonly questions: readonly (Question & { readonly options: readonly Choice[] })[];
};

/** Multiple choice (7.1, 7.3): `choose` answers each, from at least two more options. */
export function chooseRules(group: ChoiceGroup, context: z.RefinementCtx): void {
  const choose = group.choose ?? 1;
  group.questions.forEach((question, index) => {
    const ids = idsOf(question.options);
    if (ids.length < choose + 2)
      problem(context, at(index, "options"), `"options" must list at least ${String(choose + 2)}`);
    if (question.answers.length !== choose)
      problem(
        context,
        at(index, "answers"),
        `this question asks for ${String(choose)} option(s), so it needs exactly ${String(choose)} answer(s): option ids`,
      );
    question.answers
      .filter((value) => !ids.includes(value))
      .forEach((value) => {
        problem(
          context,
          at(index, "answers"),
          `the answer "${value}" is not one of the option ids (${ids.join(", ")})`,
        );
      });
  });
}

const GAP_MARK = /\{(\d+)\}/g;

/** Each question's gap is written once as {n} in the body, and every gap has its question. */
export function gapRules(
  body: string,
  questions: readonly { readonly number: number }[],
  context: z.RefinementCtx,
): void {
  const numbers = questions.map((question) => question.number);
  questions.forEach((question, index) => {
    const found = body.split(`{${String(question.number)}}`).length - 1;
    if (found !== 1)
      problem(
        context,
        at(index, "number"),
        `its gap must appear exactly once as {${String(question.number)}} (found ${String(found)} times)`,
      );
  });
  [...body.matchAll(GAP_MARK)]
    .map((match) => Number(match[1]))
    .filter((gap) => !numbers.includes(gap))
    .forEach((gap) => {
      problem(
        context,
        [],
        `there is a gap {${String(gap)}} but no question ${String(gap)} in this group`,
      );
    });
}
