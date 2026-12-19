import type { z } from "zod";

import { problem } from "./fields";
import { QUESTION_TYPES, joinWords } from "./words";

/**
 * The checks on the whole Test that read every question group, made even when other parts of
 * the file are wrong, so that every problem is listed at once (story 212): the question numbers
 * run 1, 2, 3 through the whole Test, and each Question Type is one its Module may use.
 */

type Raw = Readonly<Record<string, unknown>>;

function isRecord(value: unknown): value is Raw {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function itemsAt(value: unknown, key: string): readonly unknown[] {
  const found = isRecord(value) ? value[key] : undefined;
  return Array.isArray(found) ? found : [];
}

const isWhole = (value: unknown): value is number =>
  typeof value === "number" && Number.isInteger(value);

type FoundGroup = { readonly group: Raw; readonly path: readonly (string | number)[] };

/** Every question group of a Reading or Listening Test, with where it is in the file. */
export function groupsIn(raw: unknown): FoundGroup[] {
  const name = isRecord(raw) ? raw["module"] : undefined;
  if (name !== "reading" && name !== "listening") return [];
  const holder = name === "reading" ? "passages" : "parts";
  return itemsAt(isRecord(raw) ? raw[name] : undefined, holder).flatMap((section, index) =>
    itemsAt(section, "groups").flatMap((group, groupIndex) =>
      isRecord(group) ? [{ group, path: [name, holder, index, "groups", groupIndex] }] : [],
    ),
  );
}

/** The numbers a group's questions use: a "choose two" question uses two (7.3). */
function numbersOf(group: Raw): number[] {
  const choose =
    group["type"] === "multiple_choice" && isWhole(group["choose"]) ? group["choose"] : 1;
  const span = choose >= 1 && choose <= 3 ? choose : 1;
  return itemsAt(group, "questions").flatMap((question) => {
    const number = isRecord(question) ? question["number"] : undefined;
    return isWhole(number) ? Array.from({ length: span }, (_, step) => number + step) : [];
  });
}

/** The question numbers of the whole Test, in the order they are written. */
export function questionNumbersIn(raw: unknown): number[] {
  return groupsIn(raw).flatMap((found) => numbersOf(found.group));
}

/**
 * The number the Test's questions start at: 1, except a Listening Express, which keeps the
 * numbers of its part of the recording (decision 210: the recording says "questions 21 to 24",
 * so the screen shows 21 to 24) and so starts at its own first number.
 */
function firstNumberOf(raw: unknown, sorted: readonly number[]): number {
  const keeps = isRecord(raw) && raw["module"] === "listening" && raw["kind"] === "express";
  return keeps ? Math.max(1, sorted[0] ?? 1) : 1;
}

function numberingRule(raw: unknown, context: z.RefinementCtx): void {
  const numbers = questionNumbersIn(raw);
  const sorted = [...numbers].sort((first, second) => first - second);
  const start = firstNumberOf(raw, sorted);
  if (sorted.some((number, index) => number !== index + start)) {
    const twice = [...new Set(sorted.filter((number, index) => sorted[index - 1] === number))];
    problem(
      context,
      [],
      twice.length > 0
        ? `question number ${twice.join(", ")} appears more than once (a "choose two" question uses two numbers)`
        : start === 1
          ? "question numbers must run 1, 2, 3 with none skipped"
          : `question numbers must run on from ${String(start)} with none skipped`,
    );
  } else if (numbers.some((number, index) => number !== sorted[index]))
    problem(context, [], "questions must be in number order");
}

function typesRule(raw: unknown, context: z.RefinementCtx): void {
  groupsIn(raw).forEach(({ group, path }) => {
    const type = group["type"];
    if (typeof type !== "string" || !(type in QUESTION_TYPES)) return;
    const modules = Object.entries(QUESTION_TYPES).find(([id]) => id === type)?.[1].modules ?? [];
    if (!modules.some((module) => module === path[0]))
      problem(context, path, `${type} is for ${joinWords(modules)} only`);
  });
}

/** Speaking parts (README section 9): each once, in order 1, 2, 3. */
function speakingPartsRule(raw: unknown, context: z.RefinementCtx): void {
  if (!isRecord(raw) || raw["module"] !== "speaking") return;
  const numbers = itemsAt(raw["speaking"], "parts").flatMap((item) => {
    const part = isRecord(item) ? item["part"] : undefined;
    return part === 1 || part === 2 || part === 3 ? [part] : [];
  });
  if (new Set(numbers).size !== numbers.length)
    problem(context, ["speaking"], "a part number appears twice");
  if (numbers.some((number, index) => index > 0 && number < (numbers[index - 1] ?? 0)))
    problem(context, ["speaking"], "parts must be in order: 1, 2, 3");
}

/** The whole-Test checks, run on the file as it was written. */
export function wholeTestRules(raw: unknown, context: z.RefinementCtx): void {
  numberingRule(raw, context);
  typesRule(raw, context);
  speakingPartsRule(raw, context);
}
