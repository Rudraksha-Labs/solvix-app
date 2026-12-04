import { GAP, TRUE_FALSE, YES_NO, type Choice, type QuestionGroup } from "@/lib/test-format";

/**
 * A question of a Result in words (ticket 23; prototype: a Result's rows): its prompt, an answer
 * as the Student sees it (a chosen option or heading with its text, True / False / Not given in
 * sentence case, a typed answer as typed), the correct answer, and the reason written for a wrong
 * choice. Pure; nothing is worked out that the Test does not say (decision 104).
 */

export type Question = QuestionGroup["questions"][number];

const FIXED: readonly string[] = [...TRUE_FALSE, ...YES_NO];

/** The prompt beside the answer; a gap in a sentence shown as "……". */
export function promptWords(group: QuestionGroup, question: Question): string {
  if ("prompt" in question) return question.prompt.replace(GAP, "……");
  const where = group.type === "summary_completion" ? "summary" : "notes";
  return `Gap ${String(question.number)} in the ${where}`;
}

/** The list a question's answer is chosen from, where it has one. */
function choicesOf(group: QuestionGroup, question: Question): readonly Choice[] {
  if ("options" in question) return question.options;
  if ("headings" in group) return group.headings;
  if ("wordList" in group) return group.wordList ?? [];
  return [];
}

/** One answer as the Student sees it: "B. A market town", "Not given", or as typed. */
export function answerWords(group: QuestionGroup, question: Question, value: string): string {
  if (FIXED.includes(value)) return value.charAt(0) + value.slice(1).toLowerCase();
  const choice = choicesOf(group, question).find((item) => item.id === value);
  if (choice?.text === undefined) return value;
  return `${choice.id}. ${choice.text}`;
}

/** The correct answer: each accepted answer, joined by "or". */
export function correctWords(group: QuestionGroup, question: Question): string {
  return question.answers.map((value) => answerWords(group, question, value)).join(" or ");
}

/** "Why your answer is wrong" (story 124): only where the Test wrote one for that choice. */
export function whyWrongWords(
  group: QuestionGroup,
  question: Question,
  given: string,
): string | null {
  if ("whyNot" in question && question.whyNot !== undefined) return question.whyNot[given] ?? null;
  return choicesOf(group, question).find((item) => item.id === given)?.whyNot ?? null;
}
