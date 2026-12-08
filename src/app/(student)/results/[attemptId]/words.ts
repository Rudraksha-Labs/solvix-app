import { bandText } from "@/lib/forms/band-tables";
import { QUESTION_TYPE_NAMES } from "@/lib/test-format";
import type { WrongReason } from "@/modules/objective-marking";
import type { TypeScore } from "@/modules/results";

/**
 * The words of a Result (ticket 23; prototype: Result: Express Mock, Result: Reading Module
 * Mock). Pure, so they are tested on their own. Right and wrong always carry a word and a mark
 * (DS-4); a Band Score is always called an estimate (DS-7).
 */

export const RESULT = {
  back: "All Results",
  answers: "Your answers",
  /** "The diagram for questions 4 to 5" (ticket 09). */
  diagram: (numbers: readonly number[]): string => {
    const first = numbers[0] ?? 0;
    const last = numbers.at(-1) ?? first;
    return first === last
      ? `The diagram for question ${String(first)}`
      : `The diagram for questions ${String(first)} to ${String(last)}`;
  },
  yours: "Your answer",
  correct: "Correct answer",
  none: "No answer",
  right: "Correct",
  wrong: "Wrong",
  whyRight: "Why this is right",
  whyWrong: "Why your answer is wrong",
  byType: "By Question Type",
  bandLabel: "Estimated Band Score",
  estimate: "An estimate, not an official IELTS score.",
  /** The Express Mock note, one sentence to a line (decision 182). */
  expressNote: ["A short test cannot estimate a Band Score.", "Take a Module Mock to see one."],
  openTests: "Open the Tests",
  timeTaken: "Time taken",
  score: "Score",
  target: "Your target band",
  seeTiers: "See the Tiers",
  clock: "The time ran out, so your answers were submitted for you.",
  lockedByType: "Breakdown by Question Type",
} as const;

type Score = { readonly right: number; readonly total: number };

/** "3 of 5". */
export function scoreWords(score: Score): string {
  return `${String(score.right)} of ${String(score.total)}`;
}

/** "57 min 12 s", "45 s", "60 min". */
export function timeWords(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  if (minutes === 0) return `${String(rest)} s`;
  return rest === 0 ? `${String(minutes)} min` : `${String(minutes)} min ${String(rest)} s`;
}

const share = (score: Score): number => (score.total === 0 ? 0 : score.right / score.total);

/** The line under an Express Mock's score, kinder the lower it is. */
export function expressLine(score: Score): string {
  const ratio = share(score);
  if (ratio === 1) return "Every one right. Clean sweep.";
  if (ratio >= 0.8) return "Nearly all of them. Strong work.";
  if (ratio >= 0.6) return "More right than wrong. Look again at the ones you missed.";
  if (ratio > 0) return "A start. The answers below show what to look at next.";
  return "A tough one. The right answers are below; try again when you are ready.";
}

const MODULE_NAMES = { reading: "Reading", listening: "Listening" } as const;

/** The line under a Module Mock's Band Score, against the Student's target when they set one. */
export function moduleLine(
  band: number,
  target: number | null,
  module: keyof typeof MODULE_NAMES,
): string {
  if (target === null) return "The breakdown below shows where the marks are.";
  if (band >= target)
    return `You reached your target of ${bandText(target)}. That is exam-ready ${MODULE_NAMES[module]}.`;
  if (band >= target - 0.5) return `Half a band from your target of ${bandText(target)}. Close.`;
  return "This is your starting line. The breakdown shows where the marks are.";
}

/** The line under a locked Band Score (story 136): the Tier's name from the Settings. */
export function lockedBandLine(score: Score, tierName: string): string {
  return `${scoreWords(score)} right. ${tierName} turns that into a Band Score.`;
}

export type Celebration = "big" | "mid" | "small";

/** How big the moment is: proportionate to the result, smaller and kinder for a weak one. */
export function celebration(score: Score, band: number | null, target: number | null): Celebration {
  if (band === null) {
    const ratio = share(score);
    return ratio >= 0.8 ? "big" : ratio >= 0.6 ? "mid" : "small";
  }
  if (target !== null && band >= target) return "big";
  return band >= 6 ? "mid" : "small";
}

/** Where the answer is found: a paragraph in Reading, a time in the recording in Listening. */
export function sourceWords(module: keyof typeof MODULE_NAMES, source: string): string {
  return module === "reading" ? `paragraph ${source}` : `at ${source}`;
}

/** The Question Type with the smallest share right (story 122). */
export function weakestType(scores: readonly TypeScore[]): string {
  const [weakest] = [...scores].sort((one, other) => share(one) - share(other));
  return weakest === undefined ? "" : QUESTION_TYPE_NAMES[weakest.type];
}

const NUMBER_WORDS = ["one", "two", "three", "four", "five"] as const;

/** Why a gap answer is wrong (story 126; prototype: a Result's row): only the word limit. */
export function reasonWords(reason: WrongReason): string {
  const count = NUMBER_WORDS[reason.limit - 1] ?? String(reason.limit);
  return `Too many words: the answer allows ${count} word${reason.limit === 1 ? "" : "s"}.`;
}

/** The words of a Writing Result (ticket 27; prototype: Writing Result without Marking). */
export const WRITING_RESULT = {
  yours: "Your answer",
  model: "Model Answer",
  modelNote: "The Test's own Model Answer: an example of a good answer to this task.",
  nothing: "Nothing was written for this task.",
  expressLine: "Written and handed in. Now read the Model Answer beside yours.",
  moduleLine: "Handed in. The Model Answers are ready to compare.",
  bothTitle: "Your answer and the Model Answer",
  words: "words",
  which: (task: string): string => `${task}: which text to show`,
} as const;

/** Under a Student's text: "120 words · 150 asked". */
export function wordsAskedWords(words: number, minimum: number): string {
  return `${String(words)} word${words === 1 ? "" : "s"} · ${String(minimum)} asked`;
}
