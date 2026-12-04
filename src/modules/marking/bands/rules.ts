import { WRITING_CRITERIA } from "@/lib/writing";

import type { CountedFacts } from "../facts";

import {
  CHECKLIST_LEVELS,
  checklistFor,
  type ChecklistQuestion,
  type CriterionIndex,
} from "./checklist";

/**
 * Turning the checklist answers and the counted facts into bands (ticket 31; spec, Writing
 * Marking; ADR 0006): fixed rules, written from the public band descriptors, kept with the
 * checklist. The AI never picks a band. Pure.
 */

/** Below the lowest level of the checklist. */
const BOTTOM = 3;
const HALF = 0.5;
/** An answer of this many words or fewer is given its band without the AI Provider. */
export const FLOOR_WORDS = 20;

/**
 * Climbing the levels: both questions of a level yes and the band is that level, and the next is
 * asked; one of the two and the band is half below it, and the climb stops; neither, it stops.
 */
export function levelBand(
  questions: readonly ChecklistQuestion[],
  answers: Readonly<Record<string, boolean>>,
): number {
  let band = BOTTOM;
  for (const level of CHECKLIST_LEVELS) {
    const yes = questions.filter((item) => item.level === level && answers[item.id] === true);
    if (yes.length === 0) return band;
    if (yes.length === 1) return level - HALF;
    band = level;
  }
  return band;
}

export type CapReason =
  "under-length" | "paragraphs" | "linking" | "spelling" | "variety" | "sentences";
export type Cap = { readonly reason: CapReason; readonly band: number };

/** Under length: the share of the minimum written, and the most the band can be below it. */
const UNDER_LENGTH: readonly (readonly [number, number])[] = [
  [0.8, 6],
  [0.6, 5],
  [0.4, 4],
  [0, 3],
];
const ONE_PARAGRAPH = { 1: 6, 2: 5 } as const;
const NO_LINKING = 4;
/** Spelling mistakes in each hundred words, and the most the band can be above it. */
const SPELLING: readonly (readonly [number, number])[] = [
  [8, 4],
  [4, 5],
];
const VARIETY_BELOW = 30;
const VARIETY_FROM_WORDS = 100;
const LOW_VARIETY = 5;
const SENTENCE_WORDS_ABOVE = 50;
const LONG_SENTENCES = 5;
const HUNDRED = 100;

const present = (caps: readonly (Cap | null)[]): readonly Cap[] =>
  caps.filter((cap) => cap !== null);

function underLengthCap(facts: CountedFacts): Cap | null {
  if (facts.words >= facts.minWords) return null;
  const share = facts.words / facts.minWords;
  const band = UNDER_LENGTH.find(([from]) => share >= from)?.[1] ?? BOTTOM;
  return { reason: "under-length", band };
}

function coherenceCaps(facts: CountedFacts, task: 1 | 2): readonly Cap[] {
  return present([
    facts.paragraphs <= 1 ? { reason: "paragraphs", band: ONE_PARAGRAPH[task] } : null,
    facts.linking.total === 0 ? { reason: "linking", band: NO_LINKING } : null,
  ]);
}

function lexicalCaps(facts: CountedFacts): readonly Cap[] {
  const rate = facts.words === 0 ? 0 : (facts.spelling.count / facts.words) * HUNDRED;
  const spelling = SPELLING.find(([above]) => rate > above)?.[1];
  const repetitive = facts.words >= VARIETY_FROM_WORDS && facts.variety < VARIETY_BELOW;
  return present([
    spelling === undefined ? null : { reason: "spelling", band: spelling },
    repetitive ? { reason: "variety", band: LOW_VARIETY } : null,
  ]);
}

function grammarCaps(facts: CountedFacts): readonly Cap[] {
  const average = facts.sentences === 0 ? 0 : facts.words / facts.sentences;
  return average > SENTENCE_WORDS_ABOVE ? [{ reason: "sentences", band: LONG_SENTENCES }] : [];
}

/** What the counted facts limit this Criterion to, each with its reason. */
export function capsFor(
  criterion: CriterionIndex,
  facts: CountedFacts,
  task: 1 | 2,
): readonly Cap[] {
  if (criterion === 0) return present([underLengthCap(facts)]);
  if (criterion === 1) return coherenceCaps(facts, task);
  if (criterion === 2) return lexicalCaps(facts);
  return grammarCaps(facts);
}

export type CriterionBand = {
  /** The Criterion's official heading. */
  readonly criterion: string;
  /** The band given: the checklist's band, limited by the counted facts. */
  readonly band: number;
  /** The band the checklist alone gave. */
  readonly checklist: number;
  /** The limits that applied (lower than the checklist's band). */
  readonly caps: readonly Cap[];
};

const INDEXES: readonly CriterionIndex[] = [0, 1, 2, 3];

/** The four Criteria's bands for one answer. */
export function criterionBands(
  task: 1 | 2,
  answers: Readonly<Record<string, boolean>>,
  facts: CountedFacts,
): readonly CriterionBand[] {
  const questions = checklistFor(task);
  return INDEXES.map((index) => {
    const checklist = levelBand(
      questions.filter((item) => item.criterion === index),
      answers,
    );
    const caps = capsFor(index, facts, task).filter((cap) => cap.band < checklist);
    const band = Math.min(checklist, ...caps.map((cap) => cap.band));
    return { criterion: WRITING_CRITERIA[task][index], band, checklist, caps };
  });
}

export type FloorBand = { readonly band: 0 | 1; readonly reason: "nothing" | "few-words" };

/**
 * The floor: nothing written is band 0 on every Criterion; twenty words or fewer is band 1, as
 * the public descriptors say. Above it, null: the checklist decides.
 */
export function floorBand(words: number): FloorBand | null {
  if (words === 0) return { band: 0, reason: "nothing" };
  return words <= FLOOR_WORDS ? { band: 1, reason: "few-words" } : null;
}

/** A tiny margin, so that a quarter computed in floating point still rounds up. */
const MARGIN = 1e-9;

/** To the nearest half band, a quarter rounding up (x.25 to x.5, x.75 to x+1). */
export function roundBand(value: number): number {
  return Math.floor(value * 2 + HALF + MARGIN) / 2;
}

/** A task's band: the mean of its four Criteria, rounded. */
export function taskBand(bands: readonly number[]): number {
  return roundBand(bands.reduce((sum, band) => sum + band, 0) / bands.length);
}

/** The Writing band: Task 2 counts twice as much as Task 1, rounded. */
export function writingBand(task1: number, task2: number): number {
  return roundBand((task1 + 2 * task2) / 3);
}
