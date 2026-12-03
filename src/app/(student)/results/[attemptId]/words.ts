/**
 * The words of the plain page after submitting (ticket 19). Pure, so they are tested on their
 * own. Right and wrong always carry a word and a mark (DS-4).
 */

export const REVIEW = {
  listLabel: "Your answers",
  yours: "Your answer:",
  none: "No answer",
  right: "Correct",
  wrong: "Wrong",
  home: "Back to Home",
} as const;

/** "7 of 10 right". */
export function rightWords(right: number, total: number): string {
  return `${String(right)} of ${String(total)} right`;
}

/** Who submitted it: the Student, or the clock at zero (story 77). */
export function submittedWords(by: "student" | "clock"): string {
  return by === "clock"
    ? "The time ran out, so your answers were submitted for you."
    : "Your answers are submitted. Here is each question, right or wrong.";
}
