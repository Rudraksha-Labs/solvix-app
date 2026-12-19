import type { Executor } from "@/lib/db";
import type { ProgressFilter } from "@/lib/forms/progress";
import type { TestKind } from "@/lib/test-format";
import { nepalDate } from "@/lib/time";
import { studentGoal } from "@/modules/accounts";
import { takeableModule } from "@/modules/attempts";
import { mockOffers, studentTier, tierOutlook } from "@/modules/entitlements";
import {
  detailsFor,
  publishedIndex,
  type IndexedTest,
  type ListedTest,
} from "@/modules/question-bank";
import { nextTest } from "@/modules/results";

import {
  applyFilter,
  bandPoints,
  criteriaBands,
  overallOf,
  periodStart,
  scorePoints,
  standingRows,
  totalsOf,
  typeRows,
  type BandPoint,
  type Overall,
  type ProgressItem,
  type ScorePoint,
  type StandingRow,
  type Totals,
  type TypeRow,
} from "./figures";
import { progressItems } from "./items";
import { nextSteps, type NextStep } from "./next";
import { STANDING_MODULES } from "./standing";
import { weekCounts, type WeekCount } from "./weeks";

/**
 * The Progress page's report (ticket 36; stories 141 to 149), for one Student, from their own
 * Results, with the filters applied here on the server. The band figures are in it only when the
 * Tier the Student is on now gives an estimated Band Score (a Setting, ADR 0003); otherwise the
 * page shows them locked and nothing of them is sent.
 */

export type GoalShown = {
  readonly targetBand: number | null;
  /** As "2027-01-24". */
  readonly examDate: string | null;
  /** Whole days from today to the exam, in Nepal time; null without a date. */
  readonly daysLeft: number | null;
};

export type ProgressReport = {
  readonly filter: ProgressFilter;
  /** No Results at all: the inviting empty page. */
  readonly empty: boolean;
  /** The Tier the Student is on now gives a Band Score: the band charts are open. */
  readonly bands: boolean;
  /** The name of the Tier the Student is on now, from Settings. */
  readonly tierName: string;
  /** The first Tier that gives a Band Score, named from Settings; null when none does. */
  readonly bandComesWith: string | null;
  readonly goal: GoalShown;
  readonly overall: Overall | null;
  /** Where each Module stands: the Module filter only (it is about now). */
  readonly standing: readonly StandingRow[];
  readonly points: readonly BandPoint[];
  readonly weeks: readonly WeekCount[];
  readonly types: readonly TypeRow[];
  readonly criteria: readonly number[] | null;
  /** Since the Student joined; never filtered. */
  readonly totals: Totals;
  readonly scores: readonly ScorePoint[];
  readonly next: readonly { readonly step: NextStep; readonly test: ListedTest | null }[];
  /** For the empty page: the first Express Mock to take. */
  readonly firstMock: ListedTest | null;
};

const DAY_MS = 24 * 60 * 60 * 1000;

function goalShown(
  goal: { readonly targetBand: number | null; readonly examDate: string | null } | null,
  at: Date,
): GoalShown {
  const examDate = goal?.examDate ?? null;
  const today = Date.parse(`${nepalDate(at)}T00:00:00Z`);
  return {
    targetBand: goal?.targetBand ?? null,
    examDate,
    daysLeft:
      examDate === null ? null : Math.round((Date.parse(`${examDate}T00:00:00Z`) - today) / DAY_MS),
  };
}

type Reads = {
  readonly items: readonly ProgressItem[];
  readonly goal: GoalShown;
  readonly bands: boolean;
  readonly bandComesWith: string | null;
  readonly tierName: string;
  readonly tests: readonly IndexedTest[];
  readonly kind: TestKind;
};

async function reads(db: Executor, studentId: string, at: Date): Promise<Reads> {
  const read = await Promise.all([
    progressItems(db, studentId, at),
    studentGoal(db, studentId),
    tierOutlook(db, studentId, at),
    publishedIndex(db),
    mockOffers(db, studentId, at),
    studentTier(db, studentId, at),
  ]);
  const [items, goal, outlook] = read;
  return {
    ...{ items, goal: goalShown(goal, at), tests: read[3], tierName: read[5].name },
    ...{ bands: outlook.bandScore, bandComesWith: outlook.bandComesWith },
    kind: read[4].kinds.module.state === "locked" ? "express" : "module",
  };
}

/** A Test of this Module and kind to take next: one not taken yet first. */
function testFor(read: Reads, module: string): IndexedTest | null {
  const own = read.tests.filter((test) => test.module === module && test.kind === read.kind);
  return nextTest(own, new Set(read.items.map((item) => item.testId)));
}

type BandFigures = Pick<ProgressReport, "overall" | "standing" | "points" | "types" | "criteria">;

const NO_BANDS: BandFigures = {
  overall: null,
  standing: [],
  points: [],
  types: [],
  criteria: null,
};

function bandFigures(
  read: Reads,
  shown: readonly ProgressItem[],
  filter: ProgressFilter,
  at: Date,
): BandFigures {
  if (!read.bands) return NO_BANDS;
  const ofModule = applyFilter(read.items, { module: filter.module, kind: null, period: null }, at);
  const standing = standingRows(bandPoints(ofModule));
  return {
    overall: overallOf(standingRows(bandPoints(read.items))),
    ...{ standing, points: bandPoints(shown), types: typeRows(shown) },
    criteria: criteriaBands(shown),
  };
}

type ChosenNext = readonly { readonly step: NextStep; readonly test: IndexedTest | null }[];

function nextOf(read: Reads, figures: BandFigures, filter: ProgressFilter): ChosenNext {
  const modules = STANDING_MODULES.filter(
    (module) => filter.module === null || module === filter.module,
  );
  const steps = nextSteps({ modules, ...figures, target: read.goal.targetBand });
  return steps.map((step) => ({ step, test: testFor(read, step.module) }));
}

function firstMockOf(read: Reads): IndexedTest | null {
  return read.tests.find((test) => test.kind === "express" && takeableModule(test.module)) ?? null;
}

/** The next steps' Tests and the first mock with their details, read for just those. */
async function withDetails(
  db: Executor,
  next: ChosenNext,
  first: IndexedTest | null,
): Promise<Pick<ProgressReport, "next" | "firstMock">> {
  const details = await detailsFor(db, [...next.map((item) => item.test), first]);
  return {
    next: next.map((item, index) => ({ step: item.step, test: details[index] ?? null })),
    firstMock: details[next.length] ?? null,
  };
}

export async function progressReport(
  db: Executor,
  input: { readonly studentId: string; readonly filter: ProgressFilter; readonly at: Date },
): Promise<ProgressReport> {
  const { filter, at } = input;
  const read = await reads(db, input.studentId, at);
  const shown = applyFilter(read.items, filter, at);
  const figures = bandFigures(read, shown, filter, at);
  return {
    ...{ filter, empty: read.items.length === 0, goal: read.goal, ...figures },
    ...{ bands: read.bands, bandComesWith: read.bandComesWith, tierName: read.tierName },
    weeks: weekCounts(shown, periodStart(filter, at), at),
    totals: read.bands ? totalsOf(read.items) : { ...totalsOf(read.items), best: null },
    scores: scorePoints(shown.filter((item) => item.kind === "express")),
    ...(await withDetails(db, nextOf(read, figures, filter), firstMockOf(read))),
  };
}
