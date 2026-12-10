import type { TestKind, TestModule } from "@/lib/test-format";
import type { KindOffer, TierAbove, TierOutlook } from "@/modules/entitlements";
import type { ModuleStanding, StandingModule } from "@/modules/progress";
import type { IndexedTest, ListedTest } from "@/modules/question-bank";
import { nextTest, type Taken } from "@/modules/results";

import { MODULE_NAMES } from "../tests/_words/test-words";

/**
 * What Home shows (ticket 33; stories 36 to 40; decisions 110 and 121), worked out on the server
 * from the published Tests, the Student's standing in each Module, what Entitlements offers and
 * the Tiers in Settings. Pure, so it is tested on its own.
 */

/** The Modules with a tile that opens its Tests (Speaking's tile is "Coming soon"). */
export const TILE_MODULES = ["reading", "listening", "writing"] as const;

export type TileView =
  | { readonly module: StandingModule; readonly state: "new" }
  | {
      readonly module: StandingModule;
      readonly state: "band";
      readonly band: number;
      /** The band minus the one before; null for the first. */
      readonly change: number | null;
    }
  | {
      readonly module: StandingModule;
      readonly state: "figure";
      readonly kind: TestKind;
      /** Right of total; null for Writing, which shows "Taken". */
      readonly figure: { readonly right: number; readonly total: number } | null;
      /** The Tier a Band Score comes with, when the Student's Tier has none. */
      readonly bandWith: string | null;
    };

function tileOf(standing: ModuleStanding | undefined, outlook: TierOutlook): TileView | null {
  if (standing === undefined) return null;
  const { module, band, previousBand } = standing;
  if (band !== null)
    return {
      module,
      state: "band",
      band,
      change: previousBand === null ? null : band - previousBand,
    };
  return {
    ...{ module, state: "figure", kind: standing.kind, figure: standing.figure },
    bandWith: outlook.bandScore ? null : outlook.bandComesWith,
  };
}

/** One tile for each Module with Tests: its newest band, else its newest figure, else new. */
export function tilesOf(
  modules: readonly ModuleStanding[],
  outlook: TierOutlook,
): readonly TileView[] {
  return TILE_MODULES.map(
    (module) =>
      tileOf(
        modules.find((item) => item.module === module),
        outlook,
      ) ?? { module, state: "new" },
  );
}

/** How a Module stands, to find the weakest: its band, else its share right on the band's scale. */
function standingScore(standing: ModuleStanding): number | null {
  if (standing.band !== null) return standing.band;
  return standing.figure === null ? null : (standing.figure.right / standing.figure.total) * 9;
}

type Ordered = { readonly module: StandingModule; readonly why: "new" | "lowest" | null };

/** Modules not tried first, then the weakest first; a Module with no figure comes last. */
function modulesInOrder(modules: readonly ModuleStanding[]): readonly Ordered[] {
  const fresh = TILE_MODULES.filter((module) => !modules.some((item) => item.module === module));
  const scored = modules
    .map((item) => ({ module: item.module, score: standingScore(item) }))
    .sort((one, two) => (one.score ?? Infinity) - (two.score ?? Infinity));
  const lowest = scored.filter((item) => item.score !== null).length > 1 ? scored[0] : undefined;
  return [
    ...fresh.map((module) => ({ module, why: "new" as const })),
    ...scored.map((item) => ({
      module: item.module,
      why: item === lowest ? ("lowest" as const) : null,
    })),
  ];
}

/** Chosen from the light index of published Tests; the chosen one's details are read after. */
export type PickInput<T extends IndexedTest = IndexedTest> = {
  readonly tests: readonly T[];
  readonly taken: ReadonlyMap<string, Taken>;
  readonly modules: readonly ModuleStanding[];
  readonly offers: Readonly<Record<TestKind, KindOffer>>;
  /** Whether a Module's test screen is built. */
  readonly takeable: (module: TestModule) => boolean;
};

export type PickView<T extends IndexedTest = ListedTest> = {
  readonly test: T;
  readonly why: string | null;
};

const WHY: Readonly<Record<"new" | "lowest", (module: StandingModule) => string>> = {
  new: (module) => `You have not tried ${MODULE_NAMES[module]} yet.`,
  lowest: (module) => `${MODULE_NAMES[module]} is your lowest so far.`,
};

/** The kinds the Student may start now, the longer first. */
function openKinds(offers: PickInput["offers"]): readonly TestKind[] {
  return (["module", "express"] as const).filter((kind) => offers[kind].state === "open");
}

function testsOf<T extends IndexedTest>(
  input: PickInput<T>,
  module: StandingModule,
  kind: TestKind,
): readonly T[] {
  return input.tests.filter((test) => test.module === module && test.kind === kind);
}

/**
 * Today's pick (story 36, decision 110): a Test the Student may start and has not taken, in a
 * Module not yet tried, otherwise the weakest; a Module Mock before an Express Mock. When every
 * one has been taken, the first again (the Tests page's rule). Null when none can be started.
 */
export function pickOf<T extends IndexedTest>(input: PickInput<T>): PickView<T> | null {
  const order = modulesInOrder(input.modules).filter((item) => input.takeable(item.module));
  const kinds = openKinds(input.offers);
  return (
    kinds.map((kind) => untakenPick(input, order, kind)).find((pick) => pick !== null) ??
    againPick(input, order, kinds[0])
  );
}

/** The first Module in order with a Test of this kind not yet taken, and that Test. */
function untakenPick<T extends IndexedTest>(
  input: PickInput<T>,
  order: readonly Ordered[],
  kind: TestKind,
): PickView<T> | null {
  const found = order.find((item) =>
    testsOf(input, item.module, kind).some((test) => !input.taken.has(test.id)),
  );
  const test = found && nextTest(testsOf(input, found.module, kind), input.taken);
  if (!found || !test) return null;
  return { test, why: found.why === null ? null : WHY[found.why](found.module) };
}

/** Every Test has been taken: the first again, in the first Module in order. */
function againPick<T extends IndexedTest>(
  input: PickInput<T>,
  order: readonly Ordered[],
  kind: TestKind | undefined,
): PickView<T> | null {
  const [first] = order;
  const again = kind && first ? nextTest(testsOf(input, first.module, kind), input.taken) : null;
  return again === null ? null : { test: again, why: null };
}

/** The first Express Mock offered to a Student with no Results (story 40), or null for none. */
export function firstMockOf<T extends IndexedTest>(
  tests: readonly T[],
  takeable: PickInput["takeable"],
): T | null {
  const modules = TILE_MODULES.filter((module) => takeable(module));
  const express = tests.filter((test) => test.kind === "express");
  return modules.flatMap((module) => express.filter((test) => test.module === module))[0] ?? null;
}

export type AddsView = {
  readonly next: TierAbove;
  /** A higher Tier and what it gives beyond the next one. */
  readonly higher: { readonly name: string; readonly gives: readonly string[] } | null;
  /** The lowest price among them, when one is set. */
  readonly from: number | null;
};

/** What Plus and Max add, for a Basic Student not on a Trial (story 39); null otherwise. */
export function addsOf(
  outlook: TierOutlook,
  standing: { readonly rank: number; readonly trial: boolean },
): AddsView | null {
  const [next, higher] = outlook.above;
  if (standing.rank !== 0 || standing.trial || next === undefined) return null;
  const prices = outlook.above.flatMap((tier) => (tier.price === null ? [] : [tier.price]));
  const extra = higher?.gives.filter((line) => !next.gives.includes(line)) ?? [];
  return {
    next,
    higher: higher === undefined || extra.length === 0 ? null : { name: higher.name, gives: extra },
    from: prices.length === 0 ? null : Math.min(...prices),
  };
}
