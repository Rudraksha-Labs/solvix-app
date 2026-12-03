import type { z } from "zod";

import { MODULES } from "./words";

/**
 * Where a problem is, in the words the checker uses (story 212: "naming the question and the
 * field", such as "Question 7: no accepted answer"): a passage, part, task or group, and a
 * question by its own number.
 */

type Segment = PropertyKey;
type Raw = Readonly<Record<string, unknown>>;

const isRecord = (value: unknown): value is Raw =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const SECTIONS: Readonly<Record<string, string>> = {
  "reading.passages": "Passage",
  "listening.parts": "Part",
  "writing.tasks": "Task",
  "speaking.parts": "Speaking part",
};

const LISTS: Readonly<Record<string, string>> = { paragraphs: "paragraph", groups: "group" };
const CHOICES = new Set(["options", "headings", "wordList"]);

function child(value: unknown, key: Segment | undefined): unknown {
  if (Array.isArray(value) && typeof key === "number") return value[key];
  return isRecord(value) && typeof key === "string" ? value[key] : undefined;
}

function questionWords(words: string, n: string, item: unknown): string {
  if (words.startsWith("Speaking part")) return `${words}, question ${n}`;
  const number = isRecord(item) ? item["number"] : undefined;
  return typeof number === "number" && Number.isInteger(number)
    ? `Question ${String(number)}`
    : `${words}, a question with no number`;
}

/** The words for an item of a list: `key` is the list, `item` the item at `index`. */
function itemWords(words: string, key: string, index: number, item: unknown): string {
  const n = String(index + 1);
  const section = SECTIONS[`${words}.${key}`];
  if (section !== undefined) return `${section} ${n}`;
  const list = LISTS[key];
  if (list !== undefined) return `${words}, ${list} ${n}`;
  if (key === "questions") return questionWords(words, n, item);
  return CHOICES.has(key) ? `${words}, ${key} item ${n}` : words;
}

type Walk = { readonly words: string; readonly value: unknown };

function walkStep(walk: Walk, key: Segment, next: Segment | undefined): Walk {
  const inner = child(walk.value, key);
  if (typeof key !== "string") return { words: walk.words, value: inner };
  if (MODULES.some((module) => module === key) && walk.words === "" && inner !== undefined)
    return { words: key, value: inner };
  if (typeof next === "number")
    return { words: itemWords(walk.words, key, next, child(inner, next)), value: inner };
  if (key === "cueCard") return { words: `${walk.words}, cueCard`, value: inner };
  return { words: walk.words, value: inner };
}

/** The place a problem is at, as the checker names it; "" for the top of the file. */
export function placeOf(raw: unknown, path: readonly Segment[]): string {
  return path.reduce<Walk>((walk, key, position) => walkStep(walk, key, path[position + 1]), {
    words: "",
    value: raw,
  }).words;
}

/** Every problem of a refused Test, each once, with its place first. */
export function problemsOf(raw: unknown, error: z.ZodError): string[] {
  const lines = error.issues.flatMap((issue) => {
    const place = placeOf(raw, issue.path);
    return issue.message
      .split("\n")
      .map((message) => (place === "" ? message : `${place}: ${message}`));
  });
  return [...new Set(lines)];
}
