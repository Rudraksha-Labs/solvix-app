import {
  chooseOf,
  GAP,
  TRUE_FALSE,
  YES_NO,
  type Choice,
  type QuestionGroup,
} from "@/lib/test-format";
import { normalisedAnswer } from "@/modules/objective-marking";

/**
 * A question of a Result in words (ticket 23; prototype: a Result's rows): its prompt, an answer
 * as the Student sees it (a chosen option or heading with its text, True / False / Not given in
 * sentence case, a typed answer as typed), the correct answer, and the reason written for a wrong
 * choice. Pure; nothing is worked out that the Test does not say (decision 104).
 */

export type Question = QuestionGroup["questions"][number];

const FIXED: readonly string[] = [...TRUE_FALSE, ...YES_NO];

/** Where a gap with no prompt of its own is (ticket 07). */
const GAP_PLACE: Partial<Record<QuestionGroup["type"], string>> = {
  summary_completion: "summary",
  table_completion: "table",
  flow_chart_completion: "flow chart",
};

/** The prompt beside the answer; a gap in a sentence shown as "……". */
export function promptWords(group: QuestionGroup, question: Question): string {
  if ("prompt" in question) return question.prompt.replace(GAP, "……");
  return `Gap ${String(question.number)} in the ${GAP_PLACE[group.type] ?? "notes"}`;
}

/** The list a question's answer is chosen from, where it has one. */
function choicesOf(group: QuestionGroup, question: Question): readonly Choice[] {
  if ("options" in question) return question.options;
  if ("headings" in group) return group.headings;
  if ("options" in group) return group.options;
  if ("wordList" in group) return group.wordList ?? [];
  return [];
}

/**
 * One answer as the Student sees it: "B. A market town", "Paragraph B" (Matching Information,
 * ticket 07), "Not given", or as typed.
 */
export function answerWords(group: QuestionGroup, question: Question, value: string): string {
  if (FIXED.includes(value)) return value.charAt(0) + value.slice(1).toLowerCase();
  if (group.type === "matching_information") return `Paragraph ${value}`;
  const choice = choicesOf(group, question).find((item) => item.id === value);
  if (choice?.text === undefined) return value;
  return `${choice.id}. ${choice.text}`;
}

/**
 * The correct answer: each accepted answer, joined by "or" ("and" for a "choose two" question,
 * whose answers are all correct together, ticket 05). Answers that mark the same (only the
 * apostrophe differs: "Broca's" and "Broca’s") are said once, as first written.
 */
export function correctWords(group: QuestionGroup, question: Question): string {
  const seen = new Set<string>();
  const once = question.answers.filter((value) => {
    const key = normalisedAnswer(value);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  const join = chooseOf(group) > 1 ? " and " : " or ";
  return once.map((value) => answerWords(group, question, value)).join(join);
}

/**
 * "Why your answer is wrong" (story 124): only where the Test wrote one for that choice. A saved
 * answer is the Student's own text, so only the map's own keys count: "constructor" or
 * "toString" find nothing (security review, 8 December 2026).
 */
export function whyWrongWords(
  group: QuestionGroup,
  question: Question,
  given: string,
): string | null {
  if ("whyNot" in question && question.whyNot !== undefined)
    return Object.hasOwn(question.whyNot, given) ? (question.whyNot[given] ?? null) : null;
  return choicesOf(group, question).find((item) => item.id === given)?.whyNot ?? null;
}
