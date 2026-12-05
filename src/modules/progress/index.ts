/**
 * The Progress module (TRD, section 4). Its public interface: the only file other code imports.
 *
 * Responsible for: The Student's figures for the Progress page.
 *
 * Interface, in words: Goal against now; standing by Module; bands over time; tests by week;
 * Question Types; Criteria; with filters. Built (ticket 33): standing by Module for Home, the
 * newest Result of each Module with its newest Band Score and the one before, and which Tests were
 * taken, read in one pass over the Student's own Results (`moduleStanding`). Ticket 36: the
 * Progress page's report (`progressReport`), read from the Student's own Results with the filters
 * applied on the server: the Goal and the days left, the overall estimate now, where each Module
 * started and stands, bands over time, tests each week, Question Types weakest first, the Writing
 * Criteria, totals, Express Mock scores and what to do next. Band figures are left out when the
 * Tier the Student is on now gives no Band Score (Settings). The figures are pure and exported
 * for their tests.
 *
 * Its tables, when it has some, live in `tables.ts` here and are used by no other module
 * (`solvix/module-boundaries`).
 */
export { moduleStanding, STANDING_MODULES, standingFrom } from "./standing";
export type { ModuleStanding, Standing, StandingModule, StandingResult } from "./standing";
export {
  applyFilter,
  bandPoints,
  criteriaBands,
  halfBand,
  overallOf,
  scorePoints,
  standingRows,
  totalsOf,
  typeRows,
} from "./figures";
export type {
  BandPoint,
  Overall,
  ProgressItem,
  ScorePoint,
  StandingRow,
  Totals,
  TypeRow,
  TypeTally,
} from "./figures";
export { weekCounts } from "./weeks";
export type { WeekCount } from "./weeks";
export { nextSteps } from "./next";
export type { NextStep } from "./next";
export { progressReport } from "./report";
export type { GoalShown, ProgressReport } from "./report";
