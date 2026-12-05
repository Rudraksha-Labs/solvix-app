/**
 * The Progress module (TRD, section 4). Its public interface: the only file other code imports.
 *
 * Responsible for: The Student's figures for the Progress page.
 *
 * Interface, in words: Goal against now; standing by Module; bands over time; tests by week;
 * Question Types; Criteria; with filters. Built (ticket 33): standing by Module for Home, the
 * newest Result of each Module with its newest Band Score and the one before, and which Tests were
 * taken, read in one pass over the Student's own Results (`moduleStanding`).
 *
 * Its tables, when it has some, live in `tables.ts` here and are used by no other module
 * (`solvix/module-boundaries`).
 */
export { moduleStanding, STANDING_MODULES, standingFrom } from "./standing";
export type { ModuleStanding, Standing, StandingModule, StandingResult } from "./standing";
