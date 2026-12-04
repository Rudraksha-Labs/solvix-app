/**
 * How Marking is kept steady (ADR 0006; decision 100), fixed by Solvix and never Settings: the
 * provider is asked with randomness off and a fixed seed, on the pinned model of the Setting,
 * with the versioned checklist, and every answer is marked twice. The Settings page shows these.
 */

/** The checklist's version, recorded with every marking. Ticket 31 writes the checklist. */
export const CHECKLIST_VERSION = 1;

/** Every Writing answer is marked this many times (a third when they disagree; ticket 32). */
export const MARKINGS_PER_ANSWER = 2;

/** Randomness off. */
export const TEMPERATURE = 0;

/** A fixed seed, for the providers that take one. */
export const SEED = 7;
