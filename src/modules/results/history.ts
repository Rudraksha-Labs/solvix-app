import type { Executor } from "@/lib/db";
import { finishedAttempt, finishedAttemptsOfTest, type SubmittedAttempt } from "@/modules/attempts";
import { attemptMarking } from "@/modules/marking";

import {
  compareFigures,
  lastShown,
  type FigureComparison,
  type HistoryFigure,
  type Shown,
} from "./compare";
import { figureOf } from "./taken";

/**
 * Retakes, from the Student's own Results only (ticket 35; stories 66, 70 and 140; decision
 * 123): for one Result, how many times its Test was taken, which attempt it was and the
 * comparison with the Attempt just before it on that Test; for one Test, how many times it was
 * taken and the last score, for its start page.
 */

/** The comparison as a Result shows it: with the earlier Result's date when there is a figure. */
export type Comparison =
  | (Extract<FigureComparison, { state: "compared" }> & { readonly beforeAt: Date })
  | Exclude<FigureComparison, { state: "compared" }>;

export type ResultHistory = {
  readonly testId: string;
  /** How many times the Student has taken the Test. */
  readonly times: number;
  /** Which attempt this Result is, from 1. */
  readonly number: number;
  /** Null for the first attempt: there is nothing before it. */
  readonly comparison: Comparison | null;
};

export type TestHistory = { readonly times: number; readonly last: Shown | null };

const NO_FIGURE: HistoryFigure = { score: null, band: null, pending: false };

async function writingFigure(db: Executor, done: SubmittedAttempt, at: Date) {
  if (done.kind === "express" || done.copy.result.writingMarking === "none") return NO_FIGURE;
  const marking = await attemptMarking(db, done.attemptId, at);
  if (marking?.state === "ready") return { score: null, band: marking.band, pending: false };
  return { score: null, band: null, pending: true };
}

/** What one Result shows that can be compared, worked out as the Result itself does. */
export async function historyFigure(
  db: Executor,
  done: SubmittedAttempt,
  at: Date,
): Promise<HistoryFigure> {
  if (done.module === "writing") return writingFigure(db, done, at);
  const figure = figureOf(done);
  if (figure === null) return NO_FIGURE;
  return { score: { right: figure.right, total: figure.total }, band: figure.band, pending: false };
}

/** The comparison of a Result with the one before it, given both. */
async function comparisonOf(
  db: Executor,
  pair: { readonly before: SubmittedAttempt; readonly now: SubmittedAttempt },
  at: Date,
): Promise<Comparison> {
  const [before, now] = await Promise.all([
    historyFigure(db, pair.before, at),
    historyFigure(db, pair.now, at),
  ]);
  const compared = compareFigures(before, now);
  if (compared.state !== "compared") return compared;
  return { ...compared, beforeAt: pair.before.submittedAt };
}

type Ask = { readonly studentId: string; readonly attemptId: string };

/** The Result's place among its Test's Results, and how it compares; null when not the Student's. */
export async function resultHistory(
  db: Executor,
  ask: Ask,
  at: Date,
): Promise<ResultHistory | null> {
  const own = await finishedAttempt(db, ask);
  if (own?.state !== "submitted") return null;
  const taken = await finishedAttemptsOfTest(db, { studentId: ask.studentId, testId: own.testId });
  const place = taken.findIndex((item) => item.attemptId === own.attemptId);
  const [now, before] = [taken[place], taken[place + 1]];
  if (now === undefined) return null;
  return {
    ...{ testId: own.testId, times: taken.length, number: taken.length - place },
    comparison: before === undefined ? null : await comparisonOf(db, { before, now }, at),
  };
}

/** How many times the Student took a Test and its last score; null when never taken. */
export async function testHistory(
  db: Executor,
  input: { readonly studentId: string; readonly testId: string },
  at: Date,
): Promise<TestHistory | null> {
  const [newest, ...rest] = await finishedAttemptsOfTest(db, input);
  if (newest === undefined) return null;
  return { times: rest.length + 1, last: lastShown(await historyFigure(db, newest, at)) };
}
