import type { StandingRow, TypeRow } from "./figures";
import { STANDING_MODULES, type StandingModule } from "./standing";

/**
 * What to do next (ticket 36; story 144): one step for each Module, the furthest from the target
 * first, each with what holds it back most where that is known. Pure.
 */

export type NextStep = {
  readonly module: StandingModule;
  /** The band now; null when the Module has no band yet. */
  readonly now: number | null;
  /** The target less the band now; null without a band or a target. */
  readonly gap: number | null;
  /** The Module's weakest Question Type (Reading and Listening). */
  readonly weakest: TypeRow | null;
  /** The lowest Writing Criterion, by its place (0 to 3). */
  readonly lowestCriterion: number | null;
};

function lowestOf(criteria: readonly number[] | null): number | null {
  if (criteria === null || criteria.length === 0) return null;
  return criteria.indexOf(Math.min(...criteria));
}

/** Modules without a band come first, then the lowest band; ties keep the Modules' order. */
function order(a: NextStep, b: NextStep): number {
  return (a.now ?? -1) - (b.now ?? -1);
}

export function nextSteps(input: {
  readonly modules: readonly StandingModule[];
  readonly standing: readonly StandingRow[];
  readonly types: readonly TypeRow[];
  readonly criteria: readonly number[] | null;
  readonly target: number | null;
}): readonly NextStep[] {
  const { standing, types, criteria, target } = input;
  return STANDING_MODULES.filter((module) => input.modules.includes(module))
    .map((module) => {
      const now = standing.find((row) => row.module === module)?.now ?? null;
      return {
        ...{ module, now, gap: now === null || target === null ? null : target - now },
        weakest: types.find((row) => row.module === module) ?? null,
        lowestCriterion: module === "writing" ? lowestOf(criteria) : null,
      };
    })
    .sort(order);
}
