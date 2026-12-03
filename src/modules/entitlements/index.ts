/**
 * The Entitlements module (TRD, section 4). Its public interface: the only file other code imports.
 *
 * Responsible for: What a Student may do and what a Result includes (ADR 0003).
 *
 * Interface, in words: May this Student start this Test, and if not why; what is left this
 * month; what a Result for this Attempt includes; what the Tiers page may offer (request,
 * upgrade and its amount, renew).
 *
 * Its tables, when it has some, live in `tables.ts` here and are used by no other module
 * (`solvix/module-boundaries`). Empty until the ticket that builds it.
 */
export { studentTier } from "./tier";
export type { StudentTier } from "./tier";
