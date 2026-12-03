import type { AdminState } from "@/modules/accounts";

import { slowDownText } from "../../../(auth)/_components/refusal";

/**
 * What the Admins page says (stories 176 and 177; prototype: Admins): each state in words, why
 * Deactivate is off, and what each action did or why it was refused. Pure, for the page and tests.
 */

export type StateKind = "ok" | "wait" | "off";

const STATES: Readonly<Record<AdminState, { text: string; kind: StateKind }>> = {
  invited: { text: "Invited, not joined yet", kind: "wait" },
  active: { text: "Active", kind: "ok" },
  deactivated: { text: "Deactivated", kind: "off" },
};

export function stateWords(state: AdminState): { text: string; kind: StateKind } {
  return STATES[state];
}

const YOURSELF = "You cannot deactivate yourself. Ask another Admin.";
const LAST_ACTIVE = "The last active Admin cannot be deactivated.";

export function blockedWords(reason: "yourself" | "last-active" | null): string | null {
  if (reason === null) return null;
  return reason === "yourself" ? YOURSELF : LAST_ACTIVE;
}

export type AdminsAction = "invite" | "again" | "cancel" | "deactivate" | "reactivate";

/** What an admin action answered, as the page receives it. */
export type AdminsResult =
  | { readonly ok: true; readonly email: string }
  | { readonly ok: true; readonly name: string }
  | { readonly ok: false; readonly reason: string; readonly retryAfterSeconds?: number }
  | { readonly problem: "not-found" };

const REFUSALS: Readonly<Record<string, string>> = {
  taken: "This email already belongs to a Solvix account or an invite.",
  invalid: "Type an email address, like you@example.com.",
  yourself: YOURSELF,
  "last-active": LAST_ACTIVE,
};
const GONE = "That Admin or invite is no longer here. The list is up to date now.";

function doneWords(action: AdminsAction, who: string): string {
  switch (action) {
    case "invite":
      return `Invite sent to ${who}. The code works once, for 48 hours.`;
    case "again":
      return `A new one-time code was sent to ${who}. The old one no longer works.`;
    case "cancel":
      return `The invite to ${who} was cancelled.`;
    case "deactivate":
      return `${who} is deactivated.`;
    case "reactivate":
      return `${who} can open the admin panel again.`;
  }
}

export function resultWords(
  action: AdminsAction,
  result: AdminsResult,
): { readonly text: string; readonly failed: boolean } {
  if ("problem" in result) return { text: GONE, failed: true };
  if (result.ok)
    return {
      text: doneWords(action, "email" in result ? result.email : result.name),
      failed: false,
    };
  if (result.reason === "slow-down")
    return { text: slowDownText(result.retryAfterSeconds ?? 0), failed: true };
  return { text: REFUSALS[result.reason] ?? GONE, failed: true };
}
