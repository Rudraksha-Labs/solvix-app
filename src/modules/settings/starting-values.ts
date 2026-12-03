/**
 * The starting values of the Settings (TRD 5.3; spec, Implementation Decisions), seeded on first
 * deploy and then owned by the admin panel (ticket 10). Code reads a Setting through this module;
 * no other code writes a Tier's name.
 */
export const STARTING_TIER_NAMES = ["Basic", "Plus", "Max"] as const;
