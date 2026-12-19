import type { Work, WorkGroup } from "./work";

/**
 * The numbers the form shows (story 224: question numbers renumber themselves): questions run 1,
 * 2, 3 through the whole Test in order; paragraphs are lettered A, B, C; a Multiple Choice
 * question's options are A, B, C; headings are i, ii, iii. None is kept in the work.
 */

export const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

const ROMAN = [
  "i",
  "ii",
  "iii",
  "iv",
  "v",
  "vi",
  "vii",
  "viii",
  "ix",
  "x",
  "xi",
  "xii",
  "xiii",
  "xiv",
  "xv",
  "xvi",
] as const;

/** The letter of the item at this place: A for the first. */
export function letterAt(index: number): string {
  return LETTERS.charAt(index);
}

/** The roman numeral of the heading at this place: i for the first. */
export function romanAt(index: number): string {
  return ROMAN[index] ?? String(index + 1);
}

/** Where a heading's numeral is in the list; -1 when it is not one. */
export function romanIndex(id: string): number {
  return ROMAN.findIndex((numeral) => numeral === id);
}

/** A group's first and last question number; `to` is below `from` when it has none. */
export type GroupRange = { readonly from: number; readonly to: number };

type Sectioned = { readonly groups: readonly WorkGroup[] };

/** The sections of a Reading or Listening Test that hold question groups; none for Writing. */
export function sectionsWithGroups(work: Work): readonly Sectioned[] {
  if (work.module === "reading") return work.passages;
  if (work.module === "listening") return work.parts;
  return [];
}

/** How many numbers each question of the group uses: a "choose two" question uses two. */
export function numbersPerQuestion(group: WorkGroup): number {
  return group.type === "multiple_choice" ? group.choose : 1;
}

/** How many numbers a group's questions use (ticket 05). */
export function numbersUsedBy(group: WorkGroup): number {
  return group.questions.length * numbersPerQuestion(group);
}

/** The number the Test's questions start at: 1, or a Listening Express Mock's own (decision 210). */
export function firstNumber(work: Work): number {
  return work.module === "listening" && work.kind === "express" ? (work.firstNumber ?? 1) : 1;
}

/** Each group's numbers, section by section, counted through the whole Test from its first. */
export function groupRanges(work: Work): readonly (readonly GroupRange[])[] {
  let last = firstNumber(work) - 1;
  return sectionsWithGroups(work).map((section) =>
    section.groups.map((group) => {
      const from = last + 1;
      last += numbersUsedBy(group);
      return { from, to: last };
    }),
  );
}

/** A section's numbers: from its first group's first to its last group's last. */
export function sectionRange(ranges: readonly GroupRange[], before: number): GroupRange {
  const first = ranges[0];
  const final = ranges.at(-1);
  if (first === undefined || final === undefined) return { from: before + 1, to: before };
  return { from: first.from, to: final.to };
}

/** How many questions the Test has. */
export function questionTotal(work: Work): number {
  return sectionsWithGroups(work).reduce(
    (total, section) =>
      total + section.groups.reduce((sum, group) => sum + numbersUsedBy(group), 0),
    0,
  );
}

const OWN_GAP = /\{#(\d+)\}/g;
const TEST_GAP = /\{(\d+)\}/g;

/** A summary's text with the Test's numbers: the group's own `{#k}` becomes `{from + k - 1}`. */
export function textWithNumbers(text: string, from: number): string {
  return text.replace(OWN_GAP, (_, own: string) => `{${String(from + Number(own) - 1)}}`);
}

/** A summary's text as kept: a gap at or after the group's first number becomes its own `{#k}`. */
export function textWithOwnGaps(text: string, from: number): string {
  return text.replace(TEST_GAP, (whole, shown: string) =>
    Number(shown) >= from ? `{#${String(Number(shown) - from + 1)}}` : whole,
  );
}

/** The group's own gap token for its k-th question (from 1). */
export function ownGap(k: number): string {
  return `{#${String(k)}}`;
}
