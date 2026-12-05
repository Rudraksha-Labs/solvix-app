/**
 * The retake comparison and attempt numbers (ticket 35; stories 137 and 140; decision 123; spec,
 * Tests, the Tests page and retakes). Pure. A Result is compared with the Student's previous
 * submitted Attempt on the same Test using the figure both Results show: the estimated Band Score
 * where both show one, else the score (right of total, by its share when the totals differ). A
 * Writing Result shows a band once its Marking is ready, and a Writing Express Mock shows none.
 */

/** What one Result shows that can be compared. */
export type HistoryFigure = {
  readonly score: { readonly right: number; readonly total: number } | null;
  readonly band: number | null;
  /** A Writing Marking still being prepared: its band is not known yet. */
  readonly pending: boolean;
};

/** A figure as the words show it: "3 of 5" or an estimated Band Score. */
export type Shown =
  | { readonly kind: "score"; readonly right: number; readonly total: number }
  | { readonly kind: "band"; readonly band: number };

export type Trend = "better" | "same" | "lower";

export type FigureComparison =
  | {
      readonly state: "compared";
      readonly trend: Trend;
      readonly before: Shown;
      readonly now: Shown;
    }
  | { readonly state: "pending" }
  | { readonly state: "times-only" };

const trendOf = (difference: number): Trend =>
  difference > 0 ? "better" : difference < 0 ? "lower" : "same";

/** Compares two Results of one Test, the earlier first. */
export function compareFigures(before: HistoryFigure, now: HistoryFigure): FigureComparison {
  if (before.pending || now.pending) return { state: "pending" };
  if (before.band !== null && now.band !== null)
    return {
      state: "compared",
      trend: trendOf(now.band - before.band),
      before: { kind: "band", band: before.band },
      now: { kind: "band", band: now.band },
    };
  const [was, is] = [before.score, now.score];
  if (was === null || is === null) return { state: "times-only" };
  return {
    state: "compared",
    trend: trendOf(is.right * was.total - was.right * is.total),
    before: { kind: "score", ...was },
    now: { kind: "score", ...is },
  };
}

/** The figure a Result shows on its own (the start page's "Last score"); null when none. */
export function lastShown(figure: HistoryFigure): Shown | null {
  if (figure.pending) return null;
  if (figure.band !== null) return { kind: "band", band: figure.band };
  return figure.score === null ? null : { kind: "score", ...figure.score };
}

export type AttemptNumber = { readonly number: number; readonly of: number };

/** Each Attempt's place among its Test's Attempts ("attempt 2 of 3"), given oldest first. */
export function attemptNumbers(
  order: readonly { readonly attemptId: string; readonly testId: string }[],
): ReadonlyMap<string, AttemptNumber> {
  const counts = new Map<string, number>();
  const places = order.map(({ attemptId, testId }) => {
    const number = (counts.get(testId) ?? 0) + 1;
    counts.set(testId, number);
    return { attemptId, testId, number };
  });
  return new Map(
    places.map(({ attemptId, testId, number }) => [
      attemptId,
      { number, of: counts.get(testId) ?? number },
    ]),
  );
}
