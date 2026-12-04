import type { Executor } from "@/lib/db";
import { finishedAttempts, type SubmittedAttempt } from "@/modules/attempts";
import { bandFor, markGroups } from "@/modules/objective-marking";

import { included } from "./result";

/**
 * Which Tests a Student has taken, how often, and the last and best score (ticket 24; stories 64
 * and 65; decisions 122 and 123): worked out from this Student's own Results every time, never
 * stored on a Test. A score is the figure the Result shows: "4 of 5", or the estimated Band
 * Score where the Result has one. A Writing Result has no figure here yet, so it shows "Taken".
 */

/** The figure a Result shows: right of total, and the Band Score when the Result has one. */
export type Figure = {
  readonly right: number;
  readonly total: number;
  readonly band: number | null;
};

export type Taken = {
  readonly times: number;
  /** The newest Result's figure; null when the Result has none (Writing). */
  readonly last: Figure | null;
  /** The best figure when taken more than once; null when once, or when none has a figure. */
  readonly best: Figure | null;
};

/** One Result as the badge needs it, newest first in a list. */
export type ScoredResult = { readonly testId: string; readonly figure: Figure | null };

/** The figure of one submitted Attempt, as its Result shows it. */
export function figureOf(done: SubmittedAttempt): Figure | null {
  const { test } = done;
  if (test.module !== "reading" && test.module !== "listening") return null;
  const marks = markGroups(test, done.answers);
  const right = marks.filter((item) => item.marked.right).length;
  const { bandTable } = done;
  const band = included(done, test).band && bandTable !== null ? bandFor(right, bandTable) : null;
  return { right, total: marks.length, band };
}

/** The better of two figures: more right answers for the share of questions; a tie keeps the first. */
function better(best: Figure | null, figure: Figure | null): Figure | null {
  if (figure === null) return best;
  if (best === null) return figure;
  return figure.right / figure.total > best.right / best.total ? figure : best;
}

type Tally = { times: number; last: Figure | null; best: Figure | null };

/** Pure: the Taken of each Test from its Results, given newest first. */
export function takenFrom(results: readonly ScoredResult[]): ReadonlyMap<string, Taken> {
  const tallies = new Map<string, Tally>();
  for (const { testId, figure } of results) {
    const tally = tallies.get(testId);
    if (tally === undefined) tallies.set(testId, { times: 1, last: figure, best: figure });
    else
      tallies.set(testId, { ...tally, times: tally.times + 1, best: better(tally.best, figure) });
  }
  return new Map(
    [...tallies].map(([testId, tally]) => [
      testId,
      { ...tally, best: tally.times > 1 ? tally.best : null },
    ]),
  );
}

/** For each Test this Student has taken: how often, the last and the best score. */
export async function takenTests(
  db: Executor,
  studentId: string,
): Promise<ReadonlyMap<string, Taken>> {
  const done = await finishedAttempts(db, studentId);
  return takenFrom(done.map((item) => ({ testId: item.testId, figure: figureOf(item) })));
}

/**
 * The Test to offer next (spec: Tests, the Tests page and retakes; decision 110): the first not
 * yet taken in the Question Bank's order (first published first), otherwise the first. Pure.
 */
export function nextTest<T extends { readonly id: string }>(
  tests: readonly T[],
  taken: ReadonlySet<string> | ReadonlyMap<string, unknown>,
): T | null {
  return tests.find((test) => !taken.has(test.id)) ?? tests[0] ?? null;
}

/** The Student's latest Reading and Listening Module Mock bands; null for a Module not taken. */
export type LatestBands = { readonly reading: number | null; readonly listening: number | null };

/**
 * The band of the newest Reading and of the newest Listening Module Mock with a Band Score
 * (ticket 32: a Writing band far from these is out of line), from this Student's own Results.
 */
export async function latestModuleBands(db: Executor, studentId: string): Promise<LatestBands> {
  const done = await finishedAttempts(db, studentId);
  const latest = (module: "reading" | "listening"): number | null =>
    done
      .filter((item) => item.kind === "module" && item.module === module)
      .map((item) => figureOf(item)?.band ?? null)
      .find((band) => band !== null) ?? null;
  return { reading: latest("reading"), listening: latest("listening") };
}
