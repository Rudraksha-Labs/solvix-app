import type { WritingResult } from "@/modules/results";

/**
 * What the page adds to a Writing Result (ticket 31): the Student's target band, and the Tier
 * each locked part of the Marking comes with, named from the Settings (null when none does).
 */
export type WritingShown = {
  readonly target: number | null;
  readonly comesWith: { readonly marking: string | null; readonly details: string | null };
};

export const NOTHING_SHOWN: WritingShown = {
  target: null,
  comesWith: { marking: null, details: null },
};

/** How the Result stands: its Marking's state, locked, or none (an Express Mock, a preview). */
export type WritingStage = "plain" | "locked" | "preparing" | "delayed" | "ready";

export function stageOf(result: WritingResult, shown: WritingShown): WritingStage {
  if (result.marking !== null) return result.marking.state;
  if (result.locked.marking && shown.comesWith.marking !== null) return "locked";
  return "plain";
}
