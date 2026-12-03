/**
 * The Premium module (TRD, section 4). Its public interface: the only file other code imports.
 *
 * Responsible for: Premium Requests (new, renewal, upgrade), Activation, Premium Periods,
 * Trials, expiry, reminders.
 *
 * Interface, in words: Send, cancel, approve, reject a request; turn Premium on or off; start or
 * end a Trial; a Student's Tier at a moment and whether it is a Trial.
 *
 * Built so far (ticket 14): a Student's Tier at a moment and whether it is a Trial, and the bare
 * records of a Premium Period and a Trial, written directly by tests until tickets 15 and 38.
 *
 * Its tables live in `tables.ts` here and are used by no other module
 * (`solvix/module-boundaries`).
 */
export { recordPremiumPeriod, recordTrial, tierAt } from "./standing";
export type { PaidRank, PremiumPeriodRecord, PremiumStanding, TrialRecord } from "./standing";
