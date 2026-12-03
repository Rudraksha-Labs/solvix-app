/**
 * The Settings module (TRD, section 4). Its public interface: the only file other code imports.
 *
 * Responsible for: Every Setting, its validation and its history (ADR 0003).
 *
 * Interface, in words: Read a typed Setting; change it (who, why).
 *
 * Its tables, when it has some, live in `tables.ts` here and are used by no other module
 * (`solvix/module-boundaries`). Until ticket 10 builds the stored Settings, only their starting
 * values are here.
 */
export { STARTING_TIER_NAMES } from "./starting-values";
