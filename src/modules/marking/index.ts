/**
 * The Marking module (TRD, section 4). Its public interface: the only file other code imports.
 *
 * Responsible for: Writing only: counted facts, the versioned checklist, the AI Provider port,
 * checklist-to-band rules, double and third marking, flags, the daily sample, band changes,
 * jobs, retries (ADR 0006).
 *
 * Interface, in words: Ask for a Marking; run it; list failed, flagged and sampled Markings; run
 * again; keep or change a band.
 *
 * Its tables, when it has some, live in `tables.ts` here and are used by no other module
 * (`solvix/module-boundaries`). Empty until the ticket that builds it.
 */
export {};
