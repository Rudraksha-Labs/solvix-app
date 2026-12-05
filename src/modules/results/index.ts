/**
 * The Results module (TRD, section 4). Its public interface: the only file other code imports.
 *
 * Responsible for: What a Student sees for an Attempt, by the entitlement copy and the Test
 * Kind; retakes, read from the Student's own Results only.
 *
 * Interface, in words: The Result for an Attempt; a Student's list of Results with "attempt N of
 * M"; for each Test taken, how many times and the last and best score; the comparison of a
 * Result with the Attempt before on the same Test. Built (ticket 23): the Result of a Reading or
 * Listening Attempt, by the spec's table "What a Result shows, by Tier and kind". Ticket 24: for
 * each Test a Student has taken, how often and the last and best figure (`takenTests`), and the
 * Test to offer next (`nextTest`, pure). Ticket 27: the Result of a Writing Attempt, the Student's
 * text beside the Model Answer for each task, the same on every Tier (`WritingResult`). Ticket 34:
 * the Results page's lists, one Test Kind and optionally one Module at a time, newest first, a
 * page at a time, each row with the figure its Result shows (`resultsPage`). Ticket 35: retakes,
 * from the Student's own Results: a Result's attempt number and its comparison with the one
 * before (`resultHistory`, `compareFigures`), a Test's times and last score for its start page
 * (`testHistory`), and "attempt N of M" on each row of the Results list.
 *
 * Its tables, when it has some, live in `tables.ts` here and are used by no other module
 * (`solvix/module-boundaries`). It has none yet: a Result is built from the Attempt.
 */
export { attemptResult } from "./result";
export type { AttemptResult, ReadingResult, ResultQuestion, TypeScore } from "./result";
export type { WritingResult, WritingTaskResult } from "./writing";
export {
  figureOf as resultFigure,
  latestModuleBands,
  nextTest,
  takenFrom,
  takenTests,
} from "./taken";
export type { Figure, LatestBands, ScoredResult, Taken } from "./taken";
export { RESULTS_PER_PAGE, resultsPage } from "./list";
export type { ListFigure, ResultRow, ResultsPage, ResultsPageInput } from "./list";
export { attemptNumbers, compareFigures, lastShown } from "./compare";
export type { AttemptNumber, FigureComparison, HistoryFigure, Shown, Trend } from "./compare";
export { resultHistory, testHistory } from "./history";
export type { Comparison, ResultHistory, TestHistory } from "./history";
export { PREVIEW_ATTEMPT, previewResult } from "./preview";
export type { PreviewInput } from "./preview";
