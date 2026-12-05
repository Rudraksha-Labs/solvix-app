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
 * Ticket 15: who may have a Trial, starting one from an approved Consultancy Link, a Student's
 * Trial as it stands, its end told once by the daily job and seen once on Home, the Trials that
 * came from links, and who among many Students is on a Trial or paying. Ticket 37: keeping a
 * proof of payment, sending a Premium Request with the terms Entitlements gives (the Admins are
 * emailed), cancelling it while it waits, a Student's own requests, reading a proof back (its
 * Student or an Admin), and what covers a Student now for the Tiers page's countdown.
 *
 * Its tables live in `tables.ts` here and are used by no other module
 * (`solvix/module-boundaries`).
 */
export { premiumCover } from "./cover";
export type { PremiumCover } from "./cover";
export {
  cancelPremiumRequest,
  keepProof,
  proofAddress,
  sendPremiumRequest,
  studentRequests,
} from "./requests";
export type {
  KeepProofResult,
  PremiumRequestMail,
  RequestTerms,
  SendRequestDeps,
  SendRequestResult,
  StudentRequest,
} from "./requests";
export { recordPremiumPeriod, recordTrial, tierAt } from "./standing";
export type { PaidRank, PremiumPeriodRecord, PremiumStanding, TrialRecord } from "./standing";
export {
  noticeEndedTrials,
  recordTrialEndSeen,
  standingsOf,
  startTrial,
  studentTrial,
  trialEligibility,
  trialsFromLinks,
} from "./trials";
export type {
  EndedTrial,
  StartTrialInput,
  StartTrialResult,
  StudentTrial,
  TrialEligibility,
} from "./trials";
export {
  TRIALS_ENDED,
  TRIALS_ENDED_CRON,
  TRIALS_ENDED_TIME_ZONE,
  trialsEndedJob,
} from "./trials-job";
export type { TrialsEndedDeps } from "./trials-job";
