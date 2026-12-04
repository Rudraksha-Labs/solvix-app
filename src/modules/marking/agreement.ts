import { CHECKLIST_LEVELS, checklistFor, type ChecklistQuestion } from "./bands";

/**
 * Double and third marking (ticket 32; spec, Writing Marking; decisions 101 and 112; ADR 0006):
 * the thresholds and the arrangements, fixed here in one place and never Settings, so that the
 * marking cannot drift through the admin panel. Pure.
 */

/** Two markings agree when no Criterion is more than this apart. */
export const AGREE_WITHIN = 0.5;

/** A Writing band this far or further from the Student's Reading and Listening is out of line. */
export const OUT_OF_LINE_FROM = 1.5;

/** Which marking of an answer: the first, the second, and a third when needed. */
export type Ordinal = 1 | 2 | 3;

/**
 * The fixed arrangement of the same checklist for each marking: as written; one Criterion at a
 * time with its questions in reverse order; level by level across the four Criteria. Each is
 * asked with randomness off, so each marking is repeatable and the pair still independent.
 */
export const ARRANGEMENTS = ["as-written", "criterion-reversed", "level-by-level"] as const;

const CRITERIA = [0, 1, 2, 3] as const;

function criterionReversed(questions: readonly ChecklistQuestion[]): ChecklistQuestion[] {
  return CRITERIA.flatMap((criterion) =>
    questions.filter((question) => question.criterion === criterion).reverse(),
  );
}

function levelByLevel(questions: readonly ChecklistQuestion[]): ChecklistQuestion[] {
  return CHECKLIST_LEVELS.flatMap((level) =>
    CRITERIA.flatMap((criterion) =>
      questions.filter((question) => question.level === level && question.criterion === criterion),
    ),
  );
}

/** The checklist for a Task 1 or a Task 2 in the arrangement of this marking. */
export function arrangedChecklist(task: 1 | 2, ordinal: Ordinal): readonly ChecklistQuestion[] {
  const questions = checklistFor(task);
  if (ordinal === 1) return questions;
  return ordinal === 2 ? criterionReversed(questions) : levelByLevel(questions);
}

/** Whether two markings agree within half a band on every Criterion. */
export function markingsAgree(first: readonly number[], second: readonly number[]): boolean {
  return first.every((band, index) => Math.abs(band - (second[index] ?? band)) <= AGREE_WITHIN);
}

/** The Criteria whose first two markings are more than half a band apart, with every band. */
export function apartCriteria(
  names: readonly string[],
  runs: readonly (readonly number[])[],
): readonly { readonly criterion: string; readonly bands: readonly number[] }[] {
  return names.flatMap((criterion, index) => {
    const bands = runs.map((run) => run[index] ?? 0);
    const [first = 0, second = first] = bands;
    return Math.abs(first - second) > AGREE_WITHIN ? [{ criterion, bands }] : [];
  });
}

function middle(bands: readonly number[]): number {
  const sorted = [...bands].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? 0;
}

/**
 * Each Criterion's band given from the markings: of two that agree, the lower; of three, the
 * middle. (One marking alone gives its own.)
 */
export function givenBands(runs: readonly (readonly number[])[]): readonly number[] {
  const first = runs[0] ?? [];
  return first.map((_band, index) => {
    const bands = runs.map((run) => run[index] ?? 0);
    return runs.length === 2 ? Math.min(...bands) : middle(bands);
  });
}

/** The Student's latest Reading and Listening Module Mock bands; null for one not taken. */
export type OtherBands = { readonly reading: number | null; readonly listening: number | null };

/**
 * Whether the Writing band is 1.5 bands or more from the average of the Student's latest Reading
 * and Listening bands (whichever exist). With neither, there is nothing to compare: not out of line.
 */
export function outOfLine(writing: number, others: OtherBands): boolean {
  const bands = [others.reading, others.listening].filter((band) => band !== null);
  if (bands.length === 0) return false;
  const average = bands.reduce((sum, band) => sum + band, 0) / bands.length;
  return Math.abs(writing - average) >= OUT_OF_LINE_FROM;
}
