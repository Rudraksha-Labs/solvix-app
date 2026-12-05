import { dateWords } from "@/lib/time";

/**
 * What a Student's Premium card says after an Admin's change (ticket 38; stories 185 and 186;
 * prototype: One Student). Pure, for the dialogs and the tests.
 */

export type Said = { readonly text: string; readonly failed: boolean };

type Refused = { readonly ok: false; readonly reason: string } | { readonly problem: "not-found" };

const REFUSALS: Readonly<Record<string, string>> = {
  paying: "This Student is paying already. Change the end date instead.",
  none: "This Student has no Premium now. The page is up to date now.",
  past: "The end date cannot be in the past. Use “End early” to end it today.",
  invalid: "Check what you wrote, then try again.",
  "not-found": "That Student is no longer here.",
};

function refusalOf(answer: Refused): Said {
  const reason = "problem" in answer ? "not-found" : answer.reason;
  return { text: REFUSALS[reason] ?? REFUSALS["invalid"] ?? "", failed: true };
}

export type TurnOnAnswer =
  { readonly ok: true; readonly tierName: string; readonly endsAt: Date } | Refused;

export function turnedOnSaid(name: string, answer: TurnOnAnswer): Said {
  if ("problem" in answer || !answer.ok) return refusalOf(answer);
  return {
    text: `${name} has ${answer.tierName} until ${dateWords(answer.endsAt)}.`,
    failed: false,
  };
}

export type EndAnswer = { readonly ok: true; readonly freeTier: string } | Refused;

export function endedSaid(name: string, answer: EndAnswer): Said {
  if ("problem" in answer || !answer.ok) return refusalOf(answer);
  return { text: `${name} is on ${answer.freeTier} now.`, failed: false };
}

export type ChangeAnswer = { readonly ok: true; readonly endsAt: Date } | Refused;

export function changedSaid(answer: ChangeAnswer): Said {
  if ("problem" in answer || !answer.ok) return refusalOf(answer);
  return { text: `The Premium Period now ends on ${dateWords(answer.endsAt)}.`, failed: false };
}
