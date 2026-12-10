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
 * checklist. The AI never picks a band alone: its judgement of the whole answer is weighed with the
 * checklist's band and can move it by one band at most (owner, 9 December 2026). Pure.
 */

/** Below the lowest level of the checklist. */
const BOTTOM = 3;
const HALF = 0.5;
/** An answer of this many words or fewer is given its band without the AI Provider. */
export const FLOOR_WORDS = 20;

/** How many of a level's two questions are yes: 0, 1 or 2. */
function metAt(
  questions: readonly ChecklistQuestion[],
  answers: Readonly<Record<string, boolean>>,
  level: number,
): number {
  return questions.filter((item) => item.level === level && answers[item.id] === true).length;
}

/** What a level not fully met below the band costs: a whole level missed 1, half met a half. */
const COST = [1, HALF, 0] as const;

/**
 * The band reached at one fully met level (owner, 9 December 2026: the climb no longer stops at
 * the first gap): the level, less what each level below it not fully met costs, and a half more
 * when the next level up is at least half met. Null when the level is not fully met, or fewer than
 * half the questions below it are yes (a lone yes high up among noes is not a band).
 */
function bandAt(met: readonly number[], step: number): number | null {
  if (met[step] !== 2) return null;
  const below = met.slice(0, step);
  const yesBelow = below.reduce((sum, count) => sum + count, 0);
  if (yesBelow < below.length) return null;
  const cost = below.reduce((sum, count) => sum + (COST[count] ?? 0), 0);
  const level = CHECKLIST_LEVELS[step] ?? BOTTOM;
  return level - cost + ((met[step + 1] ?? 0) >= 1 ? HALF : 0);
}

/**
 * A Criterion's band from its checklist, by best fit over every level (owner, 9 December 2026):
 * each level is asked, whatever the levels below say. The band is the best that any fully met
 * level reaches (`bandAt`); with none, 3, or 3.5 when level 4 is half met. When every level up to
 * the band is met, this is the same as the old climb that stopped at the first gap.
 */
export function levelBand(
  questions: readonly ChecklistQuestion[],
  answers: Readonly<Record<string, boolean>>,
): number {
  const met = CHECKLIST_LEVELS.map((level) => metAt(questions, answers, level));
  const base = BOTTOM + ((met[0] ?? 0) >= 1 ? HALF : 0);
  const reached = met.map((_, step) => bandAt(met, step)).filter((band) => band !== null);
  return Math.max(base, ...reached);
}

/** The whole-essay judgement may move the checklist's band at most this far (owner, 9 December). */
export const OVERALL_PULL = 1;

/**
 * The checklist's band weighed with the AI's judgement of the whole answer under the same
 * Criterion, made before it answered the checklist (owner, 9 December 2026): their mean, rounded,
 * and never more than one band from the checklist's. With no judgement, the checklist's band.
 */
export function weighedBand(checklist: number, overall: number | null): number {
  if (overall === null) return checklist;
  const mean = roundBand((checklist + overall) / 2);
  return Math.min(checklist + OVERALL_PULL, Math.max(checklist - OVERALL_PULL, mean));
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
  /** The band given: the checklist's band weighed with the whole-answer judgement, then limited. */
  readonly band: number;
  /** The band the checklist alone gave. */
  readonly checklist: number;
  /** The AI's judgement of the whole answer under this Criterion, when it gave one. */
  readonly overall?: number;
  /** The limits that applied (lower than the band before them). */
  readonly caps: readonly Cap[];
};

const INDEXES: readonly CriterionIndex[] = [0, 1, 2, 3];

/**
 * The four Criteria's bands for one answer. `overall` is the AI's whole-answer judgement for each
 * Criterion, in the same order; null for a marking made before it was asked (checklist version 1).
 */
export function criterionBands(
  task: 1 | 2,
  answers: Readonly<Record<string, boolean>>,
  facts: CountedFacts,
  overall: readonly number[] | null = null,
): readonly CriterionBand[] {
  const questions = checklistFor(task);
  return INDEXES.map((index) => {
    const checklist = levelBand(
      questions.filter((item) => item.criterion === index),
      answers,
    );
    return limitedBand({ task, index, checklist, judged: overall?.[index] ?? null }, facts);
  });
}

type Weighing = {
  readonly task: 1 | 2;
  readonly index: CriterionIndex;
  readonly checklist: number;
  readonly judged: number | null;
};

/** One Criterion's band: the checklist's weighed with the judgement, then limited by the facts. */
function limitedBand(weighing: Weighing, facts: CountedFacts): CriterionBand {
  const weighed = weighedBand(weighing.checklist, weighing.judged);
  const caps = capsFor(weighing.index, facts, weighing.task).filter((cap) => cap.band < weighed);
  return {
    criterion: WRITING_CRITERIA[weighing.task][weighing.index],
    band: Math.min(weighed, ...caps.map((cap) => cap.band)),
    checklist: weighing.checklist,
    ...(weighing.judged === null ? {} : { overall: weighing.judged }),
    caps,
  };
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
