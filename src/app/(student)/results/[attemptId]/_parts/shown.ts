import type { ResultDiagram } from "@/modules/attempts";
import type { ReadingResult } from "@/modules/results";

/**
 * What the Result page shows (ticket 23): the Result as the server built it, the Student's target
 * band (their Goal now), and the Tier each locked feature comes with, named from the Settings.
 */
export type ResultShown = {
  readonly result: ReadingResult;
  readonly target: number | null;
  readonly comesWith: { readonly band: string | null; readonly explanations: string | null };
  /** The Test's diagrams, shown again above the answers (ticket 09; story 73). */
  readonly diagrams?: readonly ResultDiagram[];
};

/** At most 14 rows are staggered; the rest come with the last (prototype: a Result's rows). */
export const MOST_STAGGERED_ROWS = 14;

export const staggered = (index: number): string => String(Math.min(index, MOST_STAGGERED_ROWS));
