import { QUESTION_TYPE_NAMES, type QuestionType } from "@/lib/test-format";
import type { ReadingSheet } from "@/modules/attempts";

/**
 * The words of the running test (ticket 19; prototype: the test frame). Pure, so they are tested
 * on their own. Sentence case; glossary words keep their capitals.
 */

const plural = (count: number, one: string, many: string): string =>
  `${String(count)} ${count === 1 ? one : many}`;

/** A group's heading: "Questions 1 to 5: Multiple Choice". */
export function groupHeading(numbers: readonly number[], type: QuestionType): string {
  const first = numbers[0] ?? 0;
  const last = numbers[numbers.length - 1] ?? first;
  const range =
    first === last ? `Question ${String(first)}` : `Questions ${String(first)} to ${String(last)}`;
  return `${range}: ${QUESTION_TYPE_NAMES[type]}`;
}

/** Every question number on the sheet, in order. */
export function sheetNumbers(sheet: ReadingSheet): readonly number[] {
  return sheet.passages.flatMap((passage) =>
    passage.groups.flatMap((group) => group.questions.map((question) => question.number)),
  );
}

/** The questions not answered yet, in order. */
export function unanswered(
  numbers: readonly number[],
  answers: Readonly<Record<number, string>>,
): readonly number[] {
  return numbers.filter((number) => (answers[number] ?? "").trim() === "");
}

/** The first line of the Submit confirmation (story 79). */
export function unansweredWords(missing: readonly number[], total: number): string {
  if (missing.length === 0) return `All ${plural(total, "question is", "questions are")} answered.`;
  const verb = missing.length === 1 ? "is" : "are";
  return `${String(missing.length)} of ${plural(total, "question", "questions")} ${verb} unanswered: ${missing.join(", ")}.`;
}

/** The foot's count: "3 of 40 answered". */
export function answeredWords(answered: number, total: number): string {
  return `${String(answered)} of ${String(total)} answered`;
}

export const LEAVE = {
  title: "Leave the test?",
  timer: "The timer keeps running while you are away, and it cannot be paused.",
  saved: "Your answers so far are saved. You can come back from Home.",
  stay: "Stay here",
  leave: "Leave test",
} as const;

export const SUBMIT = {
  title: "Submit your answers?",
  final: "You cannot change your answers after this.",
  keep: "Keep working",
  submit: "Submit",
  failed: "Your answers were not submitted. Check your connection and try again.",
  timeUp: "The time is up. Submitting your answers…",
} as const;

/** The line under a group whose Question Type has no screen part yet (tickets 21 and 22). */
export const NOT_SHOWN_YET = "These questions are not shown on this screen yet.";

/** The Reading screen's panes and passages (ticket 20; prototype: Reading test). */
export const PANES = {
  show: "Show",
  passage: "Passage",
  questions: "Questions",
  passages: "Passages",
} as const;

/** "Passage 2". */
export function passageName(index: number): string {
  return `Passage ${String(index + 1)}`;
}

/** The highlighter's words (story 88; prototype: Reading test). */
export const HIGHLIGHT = {
  tool: "Highlight",
  off: "Turn on Highlight, then select words to mark them.",
  on: "Highlight is on: select words in the passage to mark them. Press a mark to remove it.",
} as const;

/** The Submit confirmation's line about flags: "Still flagged: 3, 7." */
export function flaggedWords(flagged: readonly number[]): string {
  return flagged.length === 0 ? "" : `Still flagged: ${flagged.join(", ")}.`;
}

const LIMIT_NUMBERS = ["one", "two", "three", "four", "five"] as const;

/** A gap group's word limit, shown when its instruction does not say it (ticket 21). */
export function limitWords(limit: number): string {
  const count = LIMIT_NUMBERS[limit - 1] ?? String(limit);
  const words = `${count} word${limit === 1 ? "" : "s"} at most for each answer.`;
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** Whether an instruction already says the word limit: "NO MORE THAN TWO WORDS", "ONE WORD". */
export function statesLimit(instruction: string, limit: number): boolean {
  return [...instruction.toLowerCase().matchAll(/\b(one|two|three|four|five|\d+)\s+words?\b/g)]
    .map((found) => found[1] ?? "")
    .some((count) => count === String(limit) || count === LIMIT_NUMBERS[limit - 1]);
}
