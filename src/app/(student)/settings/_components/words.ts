import type { ActionResult } from "@/lib/entry/server";

import { slowDownText, SOMETHING_WRONG } from "../../../(auth)/_components/refusal";

/**
 * What the Settings page says after a save (ticket 12): saved, or what went wrong in the page's
 * own words. Pure, so the page and the tests share it.
 */

/** Any answer of a Settings action: ok, or a refusal with its reason. */
type Answer = ActionResult<
  | { readonly ok: true }
  | { readonly ok: false; readonly reason: string; readonly retryAfterSeconds?: number }
>;

export type Outcome =
  { readonly saved: true } | { readonly saved: false; readonly problem: string };

const NOT_SAVED = "Not saved. Check what you typed and try again.";
const LOG_IN_AGAIN = "Not saved. Please log in again, then try again.";

export const WRONG_PASSWORD = "That is not your current password.";

const REASONS: Readonly<Record<string, string>> = {
  invalid: NOT_SAVED,
  "not-found": LOG_IN_AGAIN,
  "log-in": LOG_IN_AGAIN,
  wrong: WRONG_PASSWORD,
};

/** Saved, or the words for why not. */
export function outcomeOf(answer: Answer): Outcome {
  if (!answer.ok) {
    return { saved: false, problem: answer.error.code === "forbidden" ? LOG_IN_AGAIN : NOT_SAVED };
  }
  const data = answer.data;
  if (data.ok) return { saved: true };
  if (data.reason === "slow-down") {
    return { saved: false, problem: slowDownText(data.retryAfterSeconds ?? 0) };
  }
  return { saved: false, problem: REASONS[data.reason] ?? SOMETHING_WRONG };
}

/** Said when a save could not even be sent (the network failed). */
export const NOT_SENT = SOMETHING_WRONG;
