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
 * Student or an Admin), and what covers a Student now for the Tiers page's countdown. Ticket 38:
 * Activation (approving a new request, a renewal or an upgrade, which ends a running Trial),
 * rejecting with a reason, the waiting and decided requests for the Admin's page, the once-only
 * banner of a decision, and an Admin turning Premium on, ending it or moving its end directly.
 * Ticket 40: an Admin ending a Trial early or starting one by hand, and every Student's cover at
 * once for the Students list.
 * Ticket 43: for the admin Overview, how many are paying and on a Trial (`coverCounts`) and the
 * Premium Periods ending this week (`periodsEndingSoon`).
 * Ticket 39: the hourly job that emails and notifies a Student three days before their Premium
 * Period ends and emails them once it has ended, once per period, never for a period a renewal or
 * an upgrade carries on.
 *
 * Its tables live in `tables.ts` here and are used by no other module
 * (`solvix/module-boundaries`).
 */
export { changePremiumEnd, endPremiumEarly, turnPremiumOn } from "./admin-premium";
export type {
  ChangeEndResult,
  EndPremiumResult,
  TurnPremiumOnInput,
  TurnPremiumOnResult,
} from "./admin-premium";
export {
  approvalPreview,
  decidedRequests,
  waitingRequest,
  waitingRequestCount,
  waitingRequests,
} from "./admin-reads";
export type { ApprovalPreview, DecidedRequest, WaitingRequest } from "./admin-reads";
export { recordBannerSeen, requestBanner } from "./banner";
export type { RequestBanner } from "./banner";
export { coverCounts, coversOf, endTrialEarly, startTrialByHand } from "./admin-trials";
export { ENDING_SOON_MS, periodsEndingSoon } from "./endings";
export type { TellPeriod as EndingPeriod } from "./endings";
export type {
  Cover,
  EndTrialResult,
  StartTrialByHandInput,
  StartTrialByHandResult,
} from "./admin-trials";
export { PREMIUM_LIMITS } from "./limits";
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
export { approveRequest } from "./decide";
export type {
  ApproveRequestInput,
  ApproveRequestResult,
  DecideDeps,
  PremiumAdminDeps,
  PremiumDecidedMail,
} from "./decide";
export { rejectRequest } from "./reject";
export type { RejectRequestInput, RejectRequestResult } from "./reject";
export { studentPeriods } from "./periods";
export type { StudentPeriod } from "./periods";
export type { ApprovalPlan } from "./plan";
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
  PREMIUM_ENDINGS,
  PREMIUM_ENDINGS_CRON,
  PREMIUM_ENDINGS_TIME_ZONE,
  premiumEndingsJob,
} from "./endings-job";
export type { PremiumEndingMail, PremiumEndingsDeps } from "./endings-job";
export {
  TRIALS_ENDED,
  TRIALS_ENDED_CRON,
  TRIALS_ENDED_TIME_ZONE,
  trialsEndedJob,
} from "./trials-job";
export type { TrialsEndedDeps } from "./trials-job";
