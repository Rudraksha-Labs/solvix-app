/**
 * How Marking is kept steady (ADR 0006; decision 100), fixed by Solvix and never Settings: the
 * provider is asked with randomness off and a fixed seed, on the pinned model of the Setting,
 * with the versioned checklist, and every answer is marked twice. The Settings page shows these.
 */

/**
 * The checklist's version, recorded with every marking. Ticket 31 writes the checklist (1). Version
 * 2 (owner, 9 December 2026): the whole answer is judged first, the Model Answer is sent as a
 * reference, and the climb no longer stops at the first gap.
 */
export const CHECKLIST_VERSION = 2;

/** Every Writing answer is marked this many times (a third when they disagree; ticket 32). */
export const MARKINGS_PER_ANSWER = 2;

/** Randomness off. */
export const TEMPERATURE = 0;

/** A fixed seed, for the providers that take one. */
export const SEED = 7;

/**
 * The longest reply a call may write, its thinking included (owner, 10 December 2026): room for
 * a Task 2 checklist with comments, which ran out on a live marking without it.
 */
export const MAX_OUTPUT_TOKENS = 6000;
