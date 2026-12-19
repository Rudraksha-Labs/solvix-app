import type { TestModule, TestKind } from "@/lib/test-format";

import type { TestHistory } from "@/modules/results";

import { KIND_PLURALS, plural, shownWords } from "../../_words/test-words";

/**
 * The words of a Test's start page and its confirmation (ticket 19; stories 70 and 71; decision
 * 127; prototype: Start page). Pure, so they are tested on their own.
 */

export const START = {
  back: "All Tests",
  inside: "What is inside",
  before: "Before you start",
  paused: "The timer cannot be paused.",
  pausedMore: "If you leave, it keeps running.",
  ask: "Start the test now?",
  notYet: "Not yet",
  start: "Start the test",
  starting: "Starting…",
  seeTiers: "See the Tiers",
  morePremium: "Want more now? Premium comes with more mocks every month.",
  backToTests: "Back to Tests",
  goBack: "Go back to the test",
  confirmEmail: "Confirm your email before your first test.",
  enterCode: "Enter the code",
  failed: "The test did not start. Check your connection and try again.",
  noPausing: "The recording cannot be paused, rewound or skipped.",
  noPasting: "Type your answer: pasting and the browser's spelling help are switched off.",
  again: "Take it again",
  againMore: "Take it again to improve it; your earlier Results are kept.",
} as const;

/**
 * A Test taken before (ticket 35; story 70; prototype: Start page): "You have taken this 2
 * times." and "Last score 3 of 5." (none for a Result without a score).
 */
export function takenWords(taken: TestHistory): {
  readonly times: string;
  readonly last: string | null;
} {
  const times = taken.times === 1 ? "once" : `${String(taken.times)} times`;
  return {
    times: `You have taken this ${times}.`,
    last: taken.last === null ? null : `Last score ${shownWords(taken.last)}.`,
  };
}

/** The big button: "Start the 60-minute timer". */
export function startButtonWords(minutes: number): string {
  return `Start the ${String(minutes)}-minute timer`;
}

/** "One passage: “After dark”" or "3 passages: “After dark”". */
export function passageWords(count: number, title: string | null): string {
  const head = count === 1 ? "One passage" : `${String(count)} passages`;
  return title === null ? head : `${head}: “${title}”`;
}

/**
 * A Listening Test's recordings (ticket 25; prototype: Start page): "One recording, played once.
 * A sound check comes first." or, for a Module Mock, "4 parts, each played once. …".
 */
export function recordingWords(parts: number): string {
  const head =
    parts === 1
      ? "One recording, played once, then 30 seconds to check your answers."
      : `${String(parts)} parts, each played once, with 30 seconds after each to check your answers.`;
  return `${head} A sound check comes first.`;
}

/**
 * A Writing task on the start page (ticket 27; prototype: Start page): "Task 1: describe the
 * picture in at least 150 words", or "One task: at least 50 words" for an Express Mock.
 */
export function taskWords(task: {
  readonly name: string | null;
  readonly minWords: number;
  readonly picture: boolean;
}): string {
  const what = task.picture ? "describe the picture in at least" : "at least";
  return `${task.name ?? "One task"}: ${what} ${String(task.minWords)} words`;
}

/**
 * "40 questions": the start page gives the count, not a line for each Question Type (owner, 16
 * December 2026, decision 216: a Module Mock's list was too long to be of use).
 */
export function questionsWords(questions: number): string {
  return plural(questions, "question", "questions");
}

/** The allowance line of "Before you start" (story 70). */
export function allowanceWords(kind: TestKind, left: number, restartsOn: string): string {
  return `Uses 1 of this month's ${KIND_PLURALS[kind]}. You have ${String(left)} left; the count starts again on ${restartsOn}.`;
}

/**
 * The confirmation's one paragraph (decision 127): the length, no pausing, and the allowance. A
 * Listening timer starts with its recording, after the sound check (ticket 25).
 */
export function askWords(
  minutes: number,
  kind: TestKind,
  left: number,
  module?: TestModule,
): string {
  const when =
    module === "listening"
      ? "starts with the recording, after a sound check,"
      : "starts as soon as the test opens";
  return `The ${String(minutes)}-minute timer ${when} and cannot be paused. It uses 1 of this month's ${KIND_PLURALS[kind]} (${String(left)} left).`;
}

/** Why it cannot start: the Tier does not include it. */
export function notOnTierWords(kind: TestKind, comesWith: string | null): string {
  if (comesWith === null) return `${KIND_PLURALS[kind]} are not part of your Tier.`;
  return `${KIND_PLURALS[kind]} come with ${comesWith}.`;
}

/** Why it cannot start: none left this month. */
export function noneLeftWords(kind: TestKind, restartsOn: string): string {
  return `You have used this month's ${KIND_PLURALS[kind]}. The count starts again on ${restartsOn}.`;
}

/** Another test is running (story 80). */
export function inProgressWords(title: string): string {
  return `“${title}” is still in progress. Finish it before you start another test.`;
}
