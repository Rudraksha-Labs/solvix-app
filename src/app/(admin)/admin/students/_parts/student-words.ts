import type { RequestKind, RequestState } from "@/lib/forms/premium";
import { MOCK_KIND_WORDS, type MockKind } from "@/lib/forms/settings";
import { dateWords } from "@/lib/time";

import { daysLeftWords } from "./list-words";

/**
 * What one Student's page says (ticket 40; stories 184 and 187 to 191; prototype: Admin, One
 * Student): the Trial in words, the Monthly Allowance, the requests, a line of the history of
 * actions, and what each change did or why it was refused. Pure, for the page and the tests.
 */

export type Said = { readonly text: string; readonly failed: boolean };

/** The Student's one Trial as the page needs it; null when they never had one. */
export type TrialFact = {
  readonly tierName: string;
  readonly startsAt: Date;
  readonly endsAt: Date;
  readonly days: number;
  readonly running: boolean;
};

export type LinkState = "waiting" | "approved" | "rejected" | null;

/** The Trial line on the Consultancy card (prototype: One Student, "Trial"). */
export function trialWords(
  trial: TrialFact | null,
  facts: { readonly link: LinkState; readonly paying: boolean; readonly now: Date },
): string {
  if (trial?.running === true)
    return `${trial.tierName} Trial, ${dateWords(trial.startsAt)} to ${dateWords(trial.endsAt)}: ${daysLeftWords(trial.endsAt, facts.now).toLowerCase()}.`;
  if (trial !== null)
    return `Had a ${String(trial.days)}-day ${trial.tierName} Trial, from ${dateWords(trial.startsAt)}; it ended on ${dateWords(trial.endsAt)}. A Student gets the Trial once.`;
  if (facts.link === "approved")
    return facts.paying ? "Not had one; this Student is paying." : "Not had one.";
  if (facts.link === "waiting") return "Starts when the link is approved.";
  return "None. Only a Student linked to a Consultancy gets a Trial.";
}

export function linkStateWords(state: LinkState): string {
  if (state === "approved") return "Linked";
  if (state === "waiting") return "Waiting for approval";
  if (state === "rejected") return "Not approved";
  return "None";
}

/** A line of the Monthly Allowance: "3 of 8 left", with "Includes 2 extra." under it. */
export function allowanceWords(line: {
  readonly kind: MockKind;
  readonly total: number;
  readonly left: number;
  readonly extra: number;
}): { readonly label: string; readonly text: string; readonly sub: string } {
  const sub = [
    line.extra > 0 ? `Includes ${String(line.extra)} extra.` : "",
    line.kind === "full" ? "Full Mocks are coming soon." : "",
  ].join(" ");
  return {
    label: MOCK_KIND_WORDS[line.kind],
    text: `${String(line.left)} of ${String(line.total)} left`,
    sub: sub.trim(),
  };
}

const REQUEST_KIND_WORDS: Readonly<Record<RequestKind, string>> = {
  new: "New request",
  renewal: "Renewal",
  upgrade: "Upgrade",
};

const REQUEST_STATE_WORDS: Readonly<Record<RequestState, string>> = {
  waiting: "Waiting",
  approved: "Approved",
  rejected: "Not approved",
  cancelled: "Cancelled",
};

export function requestKindWords(kind: RequestKind): string {
  return REQUEST_KIND_WORDS[kind];
}

export function requestStateWords(state: RequestState): string {
  return REQUEST_STATE_WORDS[state];
}

/** "Bikash Admin approved…": the record's words begin with a capital; the line reads on. */
export function historyWhat(what: string): string {
  const text = what.trim();
  const lowered = text.charAt(0).toLowerCase() + text.slice(1);
  return lowered.endsWith(".") ? lowered : `${lowered}.`;
}

const REFUSALS: Readonly<Record<string, string>> = {
  none: "No Trial is running now. The page is up to date now.",
  paying: "This Student is paying, so a Trial cannot start.",
  had: "This Student has had a Trial. A Student gets the Trial once.",
  "not-linked": "Only a Student linked to a Consultancy can have a Trial.",
  inactive: "This account is deactivated. Reactivate it first.",
  invalid: "Check what you wrote, then try again.",
  "not-found": "That Student is no longer here.",
};

type Refused = { readonly ok: false; readonly reason: string } | { readonly problem: "not-found" };

const INVALID = { ok: false, reason: "invalid" } as const;

function refusalOf(answer: Refused): Said {
  const reason = "problem" in answer ? "not-found" : answer.reason;
  return { text: REFUSALS[reason] ?? REFUSALS["invalid"] ?? "", failed: true };
}

export type EndTrialAnswer = { readonly ok: true; readonly freeTier: string } | Refused;

export function trialEndedSaid(name: string, answer: EndTrialAnswer): Said {
  if ("problem" in answer || !answer.ok) return refusalOf(answer);
  return {
    text: `${name}'s Trial has ended. They are on ${answer.freeTier} now.`,
    failed: false,
  };
}

export type StartTrialAnswer =
  { readonly ok: true; readonly tierName: string; readonly endsAt: Date } | Refused;

export function trialStartedSaid(name: string, answer: StartTrialAnswer): Said {
  if ("problem" in answer || !answer.ok) return refusalOf(answer);
  return {
    text: `${name} has a ${answer.tierName} Trial until ${dateWords(answer.endsAt)}.`,
    failed: false,
  };
}

export type ActiveAnswer = { readonly ok: true; readonly name: string } | Refused;

export function activeSaid(active: boolean, answer: ActiveAnswer): Said {
  if ("problem" in answer || !answer.ok) return refusalOf(answer);
  return {
    text: active ? `${answer.name} can log in again.` : `${answer.name}'s account is deactivated.`,
    failed: false,
  };
}

export type ExtraAnswer =
  | { readonly ok: true; readonly amount: number; readonly kind: MockKind }
  | { readonly ok: false; readonly problems: Readonly<Record<string, string>> }
  | Refused;

/** "2 extra Module Mocks given to Sita Gurung." */
export function extraSaid(name: string, answer: ExtraAnswer): Said {
  if ("problem" in answer) return refusalOf(answer);
  if (!answer.ok) return "reason" in answer ? refusalOf(answer) : refusalOf(INVALID);
  const words = MOCK_KIND_WORDS[answer.kind];
  const noun = answer.amount === 1 ? words.slice(0, -1) : words;
  return { text: `${String(answer.amount)} extra ${noun} given to ${name}.`, failed: false };
}
