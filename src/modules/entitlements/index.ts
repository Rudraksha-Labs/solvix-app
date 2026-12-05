/**
 * The Entitlements module (TRD, section 4). Its public interface: the only file other code imports.
 *
 * Responsible for: What a Student may do and what a Result includes (ADR 0003). The one place
 * that reads the Tier rules (`solvix/tier-rules`).
 *
 * Interface, in words: May this Student start this Test, and if not why; what is left this
 * month; what a Result for this Attempt includes (the copy taken at the start); what the Tiers
 * page may offer (request, upgrade and its amount, renew: ticket 37). Built so far (ticket 14):
 * the Tier a Student is on, the Monthly Allowance with extra mocks an Admin gives, may they start
 * and the use counted at the start, the entitlement copy, and the Trial's terms. Ticket 15: the
 * Tiers' names, what a Tier gives in words, and a Student's Trial as Home and Settings show it.
 * Ticket 23: the Tier a locked Result feature comes with. Ticket 24: what the Tests page may
 * offer for each Test Kind (open, none left, or locked with what the Tier that has it gives).
 * Ticket 25: giving back the use of an Attempt cancelled before its recording could start.
 * Ticket 33: what Home shows about the Tiers: does the Tier give a Band Score, and what the Tiers
 * above add (`tierOutlook`). Ticket 37: the Tiers page (each Tier's card from Settings, the
 * Student's countdown, and the offers: a request, the upgrade with its amount, Renew) and the
 * terms of a Premium Request for the Student's choice (`tiersPage`, `requestTerms`).
 *
 * Its tables live in `tables.ts` here and are used by no other module
 * (`solvix/module-boundaries`).
 */
export type { AllowanceLine } from "./allowance";
export { grantExtraMocks } from "./grants";
export type { ExtraMocksGrant, ExtraMocksResult } from "./grants";
export { monthlyAllowance } from "./monthly";
export { mockOffers } from "./offers";
export { tierOutlook } from "./outlook";
export type { TierAbove, TierOutlook } from "./outlook";
export type { KindOffer, MockOffers } from "./offers";
export type { MonthlyAllowance } from "./monthly";
export { entitlementCopy, highestTierCopy, mayStart, returnAllowance, useAllowance } from "./start";
export type { EntitlementCopy, StartDecision, StartQuestion } from "./start";
export { resultFeatureComesWith, studentTier, tierNames, trialTerms } from "./tier";
export { tierGives, trialView } from "./trial";
export { RENEW_DAYS } from "./tier-offers";
export type { TierOffer } from "./tier-offers";
export { requestTerms, tiersPage } from "./tiers-page";
export type { CoverShown, TierCard, TierLine, TiersPage } from "./tiers-page";
export type { TrialView } from "./trial";
export type { ResultFeature, StudentTier, TrialTerms } from "./tier";
