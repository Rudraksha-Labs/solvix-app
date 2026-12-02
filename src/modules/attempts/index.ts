/**
 * The Attempts module (TRD, section 4). Its public interface: the only file other code imports.
 *
 * Responsible for: Starting, the clock, saving answers, submitting, the sweep (ADR 0004).
 *
 * Interface, in words: Start; save an answer; submit; the Attempt in progress; submit those past
 * their deadline.
 *
 * Its tables, when it has some, live in `tables.ts` here and are used by no other module
 * (`solvix/module-boundaries`). Empty until the ticket that builds it.
 */
export {};
