import "server-only";

import { getDatabase } from "@/lib/db";
import type { Goal } from "@/lib/forms/student-settings";
import { dayMonthWords } from "@/lib/time";
import { studentGoal } from "@/modules/accounts";
import { attemptInProgress, takeableModule, type InProgress } from "@/modules/attempts";
import {
  mockOffers,
  monthlyAllowance,
  studentTier,
  tierOutlook,
  type MockOffers,
  type StudentTier,
  type TierOutlook,
} from "@/modules/entitlements";
import { moduleStanding, type Standing } from "@/modules/progress";
import {
  detailsFor,
  publishedIndex,
  type IndexedTest,
  type ListedTest,
} from "@/modules/question-bank";

import type { AllowanceShown } from "../_components/allowance-panel";
import { homeTrial, type HomeTrial } from "../_trial/home-trial";
import type { GreetingShown } from "./greeting";
import {
  addsOf,
  firstMockOf,
  pickOf,
  tilesOf,
  type AddsView,
  type PickView,
  type TileView,
} from "./view";

/**
 * Everything Home shows (ticket 33; stories 32 to 41), decided on the server for this Student
 * only: the Tier and its end, the Goal's target band, the Monthly Allowance, the Trial or waiting
 * link, the test left running, today's pick or the first mock, the Module tiles, and what Plus and
 * Max add. The browser only shows it (ADR 0003, ADR 0004).
 */
export type HomeData = {
  readonly greeting: GreetingShown;
  readonly allowance: AllowanceShown;
  readonly trial: HomeTrial;
  readonly running: InProgress | null;
  readonly board: HomeBoard;
};

export type HomeBoard = {
  /** Today's pick; null for a Student with no Results, or when nothing can be started. */
  readonly pick: PickView | null;
  /** For a Student with no Results: the first Express Mock (null when none is published). */
  readonly firstMock: { readonly test: ListedTest | null } | null;
  readonly tiles: readonly TileView[];
  readonly adds: AddsView | null;
  /** The Tier the Student is on now, with when its Premium Period or Trial ends. */
  readonly tier: StudentTier;
};

async function allowanceFor(studentId: string, at: Date): Promise<AllowanceShown> {
  const allowance = await monthlyAllowance(getDatabase(), studentId, at);
  return { restartsOn: dayMonthWords(allowance.restartsAt), kinds: allowance.kinds };
}

type BoardReads = {
  readonly tests: readonly IndexedTest[];
  readonly standing: Standing;
  readonly offers: MockOffers;
  readonly outlook: TierOutlook;
  readonly tier: StudentTier;
};

/** What the board is worked out from, read together for this Student only. */
async function boardReads(studentId: string, at: Date): Promise<BoardReads> {
  const db = getDatabase();
  const read = await Promise.all([
    publishedIndex(db),
    moduleStanding(db, studentId, at),
    mockOffers(db, studentId, at),
    tierOutlook(db, studentId, at),
    studentTier(db, studentId, at),
  ]);
  return { tests: read[0], standing: read[1], offers: read[2], outlook: read[3], tier: read[4] };
}

/** The board with its pick and first mock chosen from the index, before their details. */
type ChosenBoard = Omit<HomeBoard, "pick" | "firstMock"> & {
  readonly pick: PickView<IndexedTest> | null;
  readonly firstMock: { readonly test: IndexedTest | null } | null;
};

/** The board's pieces from the Tests, the Student's standing, the offers and the Tiers. */
function boardFrom({ tests, standing, offers, outlook, tier }: BoardReads): ChosenBoard {
  const empty = standing.modules.length === 0;
  const input = { tests, ...standing, offers: offers.kinds, takeable: takeableModule };
  return {
    pick: empty ? null : pickOf(input),
    firstMock: empty ? { test: firstMockOf(tests, takeableModule) } : null,
    tiles: tilesOf(standing.modules, outlook),
    adds: addsOf(outlook, tier),
    tier,
  };
}

/** The chosen pick's and first mock's details (length and size), read for just those two. */
async function withDetails(board: ChosenBoard): Promise<HomeBoard> {
  const chosen = [board.pick?.test ?? null, board.firstMock?.test ?? null];
  const [pick, first] = await detailsFor(getDatabase(), chosen);
  return {
    ...board,
    pick: board.pick === null || !pick ? null : { ...board.pick, test: pick },
    firstMock: board.firstMock === null ? null : { test: first ?? null },
  };
}

function greetingFor(
  student: { readonly id: string; readonly name: string },
  board: HomeBoard,
  goal: Goal | null,
): GreetingShown {
  return {
    ...{ name: student.name, hasResults: board.firstMock === null },
    goal: { targetBand: goal?.targetBand ?? null, examDate: goal?.examDate ?? null },
  };
}

export async function homeData(
  student: { readonly id: string; readonly name: string },
  at: Date,
): Promise<HomeData> {
  const [board, allowance, trial, running, goal] = await Promise.all([
    boardReads(student.id, at).then(boardFrom).then(withDetails),
    allowanceFor(student.id, at),
    homeTrial(student.id, at),
    attemptInProgress(getDatabase(), student.id, at),
    studentGoal(getDatabase(), student.id),
  ]);
  return { greeting: greetingFor(student, board, goal), allowance, trial, running, board };
}
