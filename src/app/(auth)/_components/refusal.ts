import type { FormState } from "@/lib/entry/server";

/**
 * What a refused sign-up, log-in or code form says (tickets 06 and 07): the problem the server
 * named, in the form's own words, or how long to wait when there were too many tries (story 14).
 * Pure, so the browser and the tests share it.
 */

export const SOMETHING_WRONG = "Something went wrong. Please try again.";

const SECONDS_PER_MINUTE = 60;
const MINUTES_PER_HOUR = 60;

function count(amount: number, unit: string): string {
  return `${String(amount)} ${unit}${amount === 1 ? "" : "s"}`;
}

/** "Too many tries. Please wait 15 minutes, then try again." */
export function slowDownText(retryAfterSeconds: number): string {
  const minutes = Math.max(1, Math.ceil(retryAfterSeconds / SECONDS_PER_MINUTE));
  const wait =
    minutes % MINUTES_PER_HOUR === 0
      ? count(minutes / MINUTES_PER_HOUR, "hour")
      : count(minutes, "minute");
  return `Too many tries. Please wait ${wait}, then try again.`;
}

function problemIn(data: unknown): { problem: string; retryAfterSeconds: number } | null {
  if (typeof data !== "object" || data === null || !("problem" in data)) return null;
  const seconds = "retryAfterSeconds" in data ? Number(data.retryAfterSeconds) : 0;
  return { problem: String(data.problem), retryAfterSeconds: seconds };
}

/** The words for a refused form, or null when it was not sent or not refused. */
export function refusalText(
  state: FormState<unknown>,
  words: Readonly<Record<string, string>>,
): string | null {
  if (state === null) return null;
  if (!state.ok) return SOMETHING_WRONG;
  const found = problemIn(state.data);
  if (found === null) return null;
  if (found.problem === "slow-down") return slowDownText(found.retryAfterSeconds);
  return words[found.problem] ?? SOMETHING_WRONG;
}
