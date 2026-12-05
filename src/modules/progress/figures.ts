import type { ProgressFilter } from "@/lib/forms/progress";
import type { QuestionType, TestKind } from "@/lib/test-format";
import { nepalDate } from "@/lib/time";

import { STANDING_MODULES, type StandingModule } from "./standing";

/**
 * The Progress page's figures (ticket 36; stories 141 to 149), worked out from a Student's own
 * Results every time, never stored. Pure: the Results come in as items, newest first, and each
 * figure is a plain list the page draws.
 */

/** Right answers of one Question Type in one Result. */
export type TypeTally = {
  readonly type: QuestionType;
  readonly right: number;
  readonly total: number;
};

/** One Result as Progress needs it. */
export type ProgressItem = {
  readonly attemptId: string;
  readonly testId: string;
  readonly title: string;
  readonly module: StandingModule;
  readonly kind: TestKind;
  readonly startedAt: Date;
  readonly submittedAt: Date;
  /** Right of total; null for Writing, which has no such figure. */
  readonly figure: { readonly right: number; readonly total: number } | null;
  /** The estimated Band Score its Result shows (a Writing band once its Marking is ready). */
  readonly band: number | null;
  /** Reading and Listening only; empty for Writing. */
  readonly byType: readonly TypeTally[];
  /** A marked Writing Result's four Criteria, each averaged over its tasks; null otherwise. */
  readonly criteria: readonly number[] | null;
};

const DAY_MS = 24 * 60 * 60 * 1000;

/** IELTS rounding: to the nearest half band, a quarter going up (6.25 is 6.5). */
export function halfBand(value: number): number {
  return Math.round(value * 2) / 2;
}

/** The moment a period starts; null for all time. */
export function periodStart(filter: ProgressFilter, at: Date): Date | null {
  return filter.period === null ? null : new Date(at.getTime() - Number(filter.period) * DAY_MS);
}

/** The items the filters let through. */
export function applyFilter(
  items: readonly ProgressItem[],
  filter: ProgressFilter,
  at: Date,
): readonly ProgressItem[] {
  const from = periodStart(filter, at)?.getTime() ?? null;
  return items.filter(
    (item) =>
      (filter.module === null || item.module === filter.module) &&
      (filter.kind === null || item.kind === filter.kind) &&
      (from === null || item.submittedAt.getTime() > from),
  );
}

/** One Module Mock with a Band Score, a point on the chart of bands over time. */
export type BandPoint = {
  readonly attemptId: string;
  readonly title: string;
  readonly module: StandingModule;
  readonly at: Date;
  readonly band: number;
};

/** Every Module Mock with a Band Score, oldest first. */
export function bandPoints(items: readonly ProgressItem[]): readonly BandPoint[] {
  return items
    .flatMap((item) =>
      item.kind === "module" && item.band !== null
        ? [{ ...pick(item), at: item.submittedAt, band: item.band }]
        : [],
    )
    .reverse();
}

function pick(item: ProgressItem): Pick<BandPoint, "attemptId" | "title" | "module"> {
  return { attemptId: item.attemptId, title: item.title, module: item.module };
}

/** Where a Module started and where it is now. */
export type StandingRow = {
  readonly module: StandingModule;
  readonly start: number;
  readonly now: number;
  /** How many Module Mocks with a band. */
  readonly mocks: number;
};

/** Each Module with a band, in the Modules' order, from its points (oldest first). */
export function standingRows(points: readonly BandPoint[]): readonly StandingRow[] {
  return STANDING_MODULES.flatMap((module) => {
    const own = points.filter((point) => point.module === module);
    const [first] = own;
    const last = own.at(-1);
    if (first === undefined || last === undefined) return [];
    return [{ module, start: first.band, now: last.band, mocks: own.length }];
  });
}

/** The overall estimate now: the Modules' bands now, averaged and rounded as IELTS does. */
export type Overall = { readonly band: number; readonly modules: readonly StandingModule[] };

export function overallOf(rows: readonly StandingRow[]): Overall | null {
  if (rows.length === 0) return null;
  const sum = rows.reduce((total, row) => total + row.now, 0);
  return { band: halfBand(sum / rows.length), modules: rows.map((row) => row.module) };
}

/** How often one Question Type was answered right, across Results. */
export type TypeRow = TypeTally & { readonly module: StandingModule };

function share(row: { readonly right: number; readonly total: number }): number {
  return row.total === 0 ? 0 : row.right / row.total;
}

/** Each Question Type of each Module, weakest first (then the most asked first). */
export function typeRows(items: readonly ProgressItem[]): readonly TypeRow[] {
  const rows = new Map<string, TypeRow>();
  for (const item of items)
    for (const tally of item.byType) {
      const key = `${item.module}:${tally.type}`;
      const row = rows.get(key) ?? { module: item.module, type: tally.type, right: 0, total: 0 };
      rows.set(key, { ...row, right: row.right + tally.right, total: row.total + tally.total });
    }
  return [...rows.values()].sort((a, b) => share(a) - share(b) || b.total - a.total);
}

/** The four Writing Criteria averaged over marked Writing Results; null when none is marked. */
export function criteriaBands(items: readonly ProgressItem[]): readonly number[] | null {
  const marked = items.flatMap((item) => (item.criteria === null ? [] : [item.criteria]));
  const [first] = marked;
  if (first === undefined) return null;
  return first.map((_, index) =>
    halfBand(marked.reduce((total, bands) => total + (bands[index] ?? 0), 0) / marked.length),
  );
}

/** The Student's totals since they joined; never filtered. */
export type Totals = {
  readonly tests: number;
  readonly express: number;
  readonly module: number;
  readonly minutes: number;
  /** Calendar days, in Nepal time, with at least one test. */
  readonly days: number;
  readonly best: { readonly band: number; readonly module: StandingModule } | null;
  /** Express Mocks with every answer right. */
  readonly allRight: number;
};

function bestOf(items: readonly ProgressItem[]): Totals["best"] {
  return items.reduce<Totals["best"]>(
    (best, item) =>
      item.band !== null && (best === null || item.band > best.band)
        ? { band: item.band, module: item.module }
        : best,
    null,
  );
}

export function totalsOf(items: readonly ProgressItem[]): Totals {
  const ms = items.reduce(
    (sum, item) => sum + item.submittedAt.getTime() - item.startedAt.getTime(),
    0,
  );
  const express = items.filter((item) => item.kind === "express");
  return {
    ...{ tests: items.length, express: express.length, module: items.length - express.length },
    minutes: Math.round(ms / 60_000),
    days: new Set(items.map((item) => nepalDate(item.submittedAt))).size,
    best: bestOf(items),
    allRight: express.filter(
      (item) => item.figure !== null && item.figure.right === item.figure.total,
    ).length,
  };
}

/** An Express Mock's score, a bar on the chart a Student without Band Scores sees. */
export type ScorePoint = {
  readonly attemptId: string;
  readonly title: string;
  readonly module: StandingModule;
  readonly at: Date;
  /** Null for a Writing Express Mock, which shows the Model Answer, not a score. */
  readonly figure: { readonly right: number; readonly total: number } | null;
};

/** Every Express Mock, oldest first. */
export function scorePoints(items: readonly ProgressItem[]): readonly ScorePoint[] {
  return items
    .flatMap((item) =>
      item.kind === "express" ? [{ ...pick(item), at: item.submittedAt, figure: item.figure }] : [],
    )
    .reverse();
}
