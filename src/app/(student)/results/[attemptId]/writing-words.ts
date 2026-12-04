import { bandText } from "@/lib/forms/band-tables";

/**
 * The words of a Writing Result with Marking (ticket 31; prototype: Writing Result with Marking,
 * in each state, on Plus and on Max). Pure, so they are tested on their own. Every band is called
 * an estimate (DS-7); a locked piece names its Tier from the Settings (DS-9).
 */
export const MARKING = {
  bandLabel: "Estimated Writing band",
  taskStamp: "est. band",
  averageNote:
    "Each task's band is the average of its four Criteria. Task 2 counts twice as much as Task 1.",
  taskNote:
    "The average of the four Criteria below. Under each band: what Solvix counted in your answer.",
  counted: "Counted in your answer",
  wentWell: "Went well.",
  wentWrong: "What went wrong.",
  fromText: "From your text",
  preparingTag: "Marking in progress",
  delayedTag: "Taking longer than usual",
  preparingLine: "Your result is being prepared",
  delayedLine: "Your Marking is taking longer than usual",
  delayedText:
    "We are still working on it and will keep trying. You do not need to stay on this page: the Result will appear in your Results. Nothing you wrote is lost.",
  coming: "What is coming",
  received: "Your answers were received and saved",
  markingEach: "Marking each Criterion",
  queued: "Marking is still in the queue",
  goResults: "Go to Results",
  lockedLine: "Both tasks handed in. The Model Answers are ready to compare.",
  wouldShow: "What AI Marking would show",
  bandsTitle: "A Band Score for each Criterion",
  detailsTitle: "What went wrong in your answer",
  detailsInTaskTitle: "What went wrong under each Criterion",
  modelOnEveryTier: "The Model Answer below is yours on every Tier.",
  texts: "Your answer and the Model Answer",
  checkedTwice: "Checked twice",
  changeReason: "The reason:",
} as const;

/** An Admin changed this task's band after reading its Marking (story 134). */
export function bandChangedWords(change: { readonly from: number; readonly to: number }): string {
  return `An Admin read this Marking and changed the band from ${bandText(change.from)} to ${bandText(change.to)}.`;
}

const COUNT_WORDS = ["no", "one", "two", "three", "four"] as const;

/** Under "Your result is being prepared": how many answers are being marked. */
export function preparingText(tasks: number): string {
  const answers =
    tasks === 1 ? "Your answer is" : `Your ${COUNT_WORDS[tasks] ?? String(tasks)} answers are`;
  return `${answers} being marked against the four Criteria. This usually takes under a minute. Your text is below while you wait.`;
}

export function savedWords(task: string): string {
  return `${task}, saved`;
}

/** A Task's band and words, under the hero: "Task 1 band · 87 words". */
export function taskStatWords(task: string, words: number): string {
  return `${task} band · ${String(words)} word${words === 1 ? "" : "s"}`;
}

export function markingComesWith(tier: string): string {
  return `AI Marking comes with ${tier}`;
}

export function bandsLockedText(tier: string): string {
  return `Four Criteria for each task, each with its own band, with ${tier}`;
}

export function detailsLockedText(tier: string): string {
  return `Under each Criterion, with quotes from your own text, with ${tier}`;
}

export function detailsInTaskLockedText(tier: string): string {
  return `What went well and what went wrong in your own answer, with quotes from your text, with ${tier}`;
}

export function seeTierWords(tier: string): string {
  return `See ${tier}`;
}

function gapWords(gap: number): string {
  if (gap === 0.5) return "Half a band";
  if (gap === 1) return "One band";
  return `${bandText(gap)} bands`;
}

/** The line under the Writing band: against the target when set, naming the lowest Criterion. */
export function writingBandLine(band: number, target: number | null, lowest: string): string {
  if (target === null) return `Your lowest Criterion here: ${lowest}.`;
  if (band >= target) return `You reached your target of ${bandText(target)}.`;
  return `${gapWords(target - band)} from your target of ${bandText(target)}. The marks are in ${lowest}.`;
}
