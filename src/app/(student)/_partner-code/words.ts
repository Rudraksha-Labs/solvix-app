import type { ActionResult } from "@/lib/entry/server";

import { slowDownText, SOMETHING_WRONG } from "../../(auth)/_components/refusal";

/**
 * What the Partner Code pop-up and the Settings section say (ticket 13; stories 3, 4 and 19;
 * prototype: the pop-up after sign-up, Settings: Consultancy). The Trial's Tier name and days are
 * Settings (ADR 0003), passed in. Pure, for the browser and the tests.
 */

export type TrialOffer = { readonly days: number; readonly tierName: string };

/** What the server answers to a code, as the page receives it. */
export type CodeAnswer =
  | { readonly ok: true; readonly consultancy: string }
  | { readonly ok: false; readonly reason: string; readonly retryAfterSeconds?: number };

export type CodeOutcome = { readonly accepted: string } | { readonly problem: string };

/** Where the code was typed: the pop-up offers to skip, Settings to ask the Consultancy. */
export type CodePlace = "ask" | "settings";

export function trialWords(offer: TrialOffer): string {
  return `${String(offer.days)}-day ${offer.tierName} Trial`;
}

export function askLead(offer: TrialOffer): string {
  return `If a Consultancy gave you a Partner Code, type it here. An Admin approves the link, and then you get a ${trialWords(offer)}.`;
}

export function settingsLead(offer: TrialOffer): string {
  return `You are not linked to a Consultancy. If one sent you here, enter its Partner Code. An Admin approves the link, and your ${trialWords(offer)} begins then.`;
}

export function acceptedWords(
  consultancy: string,
  offer: TrialOffer,
): { readonly title: string; readonly line: string } {
  return {
    title: `Code accepted: ${consultancy}`,
    line: `Your link to ${consultancy} now waits for an Admin to approve it. Your ${trialWords(offer)} begins when it is approved.`,
  };
}

const PROBLEMS: Readonly<Record<CodePlace, Readonly<Record<string, string>>>> = {
  ask: {
    unknown: "We do not know that code. Check it, or skip for now.",
    invalid: "Type the code, or skip for now.",
    already: "You have already sent a Partner Code. See it in Settings.",
  },
  settings: {
    unknown: "We do not know that code. Check it with your Consultancy.",
    invalid: "Type the code your Consultancy gave you.",
    already: "You have already sent a Partner Code. See it in Settings.",
  },
};

/** The page's words for the server's answer: the Consultancy accepted, or what to do. */
export function answerOf(result: ActionResult<CodeAnswer>, place: CodePlace): CodeOutcome {
  if (!result.ok) return { problem: SOMETHING_WRONG };
  const answer = result.data;
  if (answer.ok) return { accepted: answer.consultancy };
  if (answer.reason === "slow-down")
    return { problem: slowDownText(answer.retryAfterSeconds ?? 0) };
  return { problem: PROBLEMS[place][answer.reason] ?? SOMETHING_WRONG };
}
