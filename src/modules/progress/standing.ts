import type { Executor } from "@/lib/db";
import type { TestKind } from "@/lib/test-format";
import { finishedAttempts, type SubmittedAttempt } from "@/modules/attempts";
import { attemptMarking } from "@/modules/marking";
import { resultFigure, takenFrom, type Taken } from "@/modules/results";

/**
 * Where a Student stands in each Module (ticket 33; stories 36 and 37), worked out from their own
 * Results every time, never stored: the newest Result's kind and figure, the newest estimated
 * Band Score and the one before it. A Reading or Listening band is the one its Result shows; a
 * Writing band is its Marking's, once ready. Also which Tests were taken, read in the same pass.
 */

/** The Modules a Student can have Results in (Speaking is "Coming soon"). */
export const STANDING_MODULES = ["reading", "listening", "writing"] as const;
export type StandingModule = (typeof STANDING_MODULES)[number];

export type ModuleStanding = {
  readonly module: StandingModule;
  /** The newest Result's Test Kind. */
  readonly kind: TestKind;
  /** The newest Result's right of total; null for Writing, which has no such figure. */
  readonly figure: { readonly right: number; readonly total: number } | null;
  /** The newest estimated Band Score its Result shows; null when none has one. */
  readonly band: number | null;
  /** The band before that one in the same Module; null when there is none. */
  readonly previousBand: number | null;
};

/** One Result as standing needs it, newest first. */
export type StandingResult = {
  readonly module: StandingModule;
  readonly kind: TestKind;
  readonly figure: ModuleStanding["figure"];
  readonly band: number | null;
};

export type Standing = {
  /** Only the Modules with at least one Result, in STANDING_MODULES order. */
  readonly modules: readonly ModuleStanding[];
  readonly taken: ReadonlyMap<string, Taken>;
};

/** Pure: each Module's standing from its Results, given newest first. */
export function standingFrom(results: readonly StandingResult[]): readonly ModuleStanding[] {
  return STANDING_MODULES.flatMap((module) => {
    const own = results.filter((result) => result.module === module);
    const [newest] = own;
    if (newest === undefined) return [];
    const bands = own.flatMap((result) => (result.band === null ? [] : [result.band]));
    return [
      {
        ...{ module, kind: newest.kind, figure: newest.figure },
        ...{ band: bands[0] ?? null, previousBand: bands[1] ?? null },
      },
    ];
  });
}

/** Writing Module Mocks read for their Marking's band: the newest few are enough for two bands. */
const WRITING_READ = 4;

async function writingBands(
  db: Executor,
  done: readonly SubmittedAttempt[],
  at: Date,
): Promise<ReadonlyMap<string, number>> {
  const newest = done
    .filter((item) => item.module === "writing" && item.kind === "module")
    .slice(0, WRITING_READ);
  const pairs = await Promise.all(
    newest.map(
      async (item) => [item.attemptId, await attemptMarking(db, item.attemptId, at)] as const,
    ),
  );
  return new Map(pairs.flatMap(([id, view]) => (view?.state === "ready" ? [[id, view.band]] : [])));
}

function isStandingModule(module: string): module is StandingModule {
  return STANDING_MODULES.some((item) => item === module);
}

function resultOf(item: SubmittedAttempt, writing: ReadonlyMap<string, number>): StandingResult[] {
  const { module, kind } = item;
  if (!isStandingModule(module)) return [];
  const figure = resultFigure(item);
  const band =
    module === "writing" ? (writing.get(item.attemptId) ?? null) : (figure?.band ?? null);
  const shown = figure === null ? null : { right: figure.right, total: figure.total };
  return [{ module, kind, figure: shown, band }];
}

export async function moduleStanding(db: Executor, studentId: string, at: Date): Promise<Standing> {
  const done = await finishedAttempts(db, studentId);
  const writing = await writingBands(db, done, at);
  return {
    modules: standingFrom(done.flatMap((item) => resultOf(item, writing))),
    taken: takenFrom(done.map((item) => ({ testId: item.testId, figure: resultFigure(item) }))),
  };
}
