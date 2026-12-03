/**
 * What Home and Settings say about the Trial and a waiting Consultancy Link (ticket 15; stories
 * 25, 27 and 29; prototype: Home and Settings during a Trial, after it, and with a waiting link).
 * The Tiers' names and the Trial's days come from Settings, passed in (DS-9). Pure.
 */

export type RunningTrialWords = {
  readonly tierName: string;
  readonly days: number;
  /** Whole calendar days left: 0 on the last day. */
  readonly daysLeft: number;
};

function daysWords(count: number): string {
  return count === 1 ? "1 day" : `${String(count)} days`;
}

export function daysLeftWords(trial: RunningTrialWords): string {
  return trial.daysLeft === 0
    ? "Your Trial ends today"
    : `${daysWords(trial.daysLeft)} of your Trial left`;
}

export function trialTitle(trial: RunningTrialWords): string {
  return trial.daysLeft === 0
    ? `Your ${trial.tierName} Trial ends today`
    : `${daysWords(trial.daysLeft)} of ${trial.tierName} left`;
}

export function dayOfWords(trial: RunningTrialWords): string {
  if (trial.daysLeft === 0) return "Today is the last day";
  const day = Math.min(trial.days, Math.max(1, trial.days - trial.daysLeft + 1));
  return `Day ${String(day)} of ${String(trial.days)}`;
}

export function endedLine(
  trial: { readonly tierName: string; readonly days: number },
  freeTier: string,
): string {
  return `Your ${String(trial.days)}-day ${trial.tierName} Trial has ended. You are on ${freeTier} now and keep the Results you earned. ${trial.tierName} brings back Module Mocks and Band Scores.`;
}

export function waitingLine(consultancy: string): string {
  return `Your link to ${consultancy} is waiting for an Admin to approve it.`;
}
