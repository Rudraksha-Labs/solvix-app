/**
 * The Premium module (TRD, section 4). Its public interface: the only file other code imports.
 *
 * Responsible for: Premium Requests (new, renewal, upgrade), Activation, Premium Periods,
 * Trials, expiry, reminders.
 *
 * Interface, in words: Send, cancel, approve, reject a request; turn Premium on or off; start or
 * end a Trial; a Student's Tier at a moment and whether it is a Trial.
 *
 * Its tables, when it has some, live in `tables.ts` here and are used by no other module
 * (`solvix/module-boundaries`). Empty until the ticket that builds it.
 */
export {};
