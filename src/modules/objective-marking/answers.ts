import {
  groupsOf,
  numbersOf,
  wordCount,
  type QuestionGroup,
  type TestFile,
} from "@/lib/test-format";

/**
 * Marking Reading and Listening by fixed rules (spec, Marking Reading and Listening; no AI). An
 * answer is right when, trimmed, with spaces collapsed, in lower case, with curly apostrophes and
 * quotes made straight and without one final full stop, it equals one of the accepted answers treated the same way. An accepted answer may mark
 * optional words in brackets, "(the) library", so both forms are accepted. A gap answer with more
 * words than its group's limit is wrong, even if it would match, and keeps that reason for the
 * Result on every Tier and kind (story 126). No other reason is worked out (decision 104).
 */

/**
 * An answer as it is compared: trimmed, spaces collapsed, lower case, curly apostrophes and quotes
 * made straight (a phone types "Broca’s"), no final full stop.
 */
export function normalisedAnswer(text: string): string {
  return text
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase()
    .replace(/[\u2018\u2019\u02bc]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/\.$/, "")
    .trim();
}

const OPTIONAL = /\(([^()]*)\)/;

/** Every form an accepted answer allows: each bracketed part kept or left out. */
function acceptedForms(accepted: string): readonly string[] {
  const found = OPTIONAL.exec(accepted);
  if (found === null) return [accepted];
  const before = accepted.slice(0, found.index);
  const after = accepted.slice(found.index + found[0].length);
  return [
    ...acceptedForms(`${before}${found[1] ?? ""}${after}`),
    ...acceptedForms(`${before}${after}`),
  ];
}

/** Whether the Student's answer equals one of the accepted answers, by the rule above. */
export function answerMatches(given: string, accepted: readonly string[]): boolean {
  const answer = normalisedAnswer(given);
  if (answer === "") return false;
  return accepted.some((one) =>
    acceptedForms(one).some((form) => normalisedAnswer(form) === answer),
  );
}

/** Why an answer is wrong, where code can say: only the word limit (decision 104). */
export type WrongReason = { readonly kind: "word_limit"; readonly limit: number };

export type Mark = { readonly right: boolean; readonly reason: WrongReason | null };

/**
 * One answer marked: right when it matches an accepted answer and, for a gap, has no more words
 * than the limit (counted as the Standard Test Format counts them, so the checker and the marker
 * agree). Over the limit, it is wrong with the reason.
 */
export function markAnswer(
  given: string,
  accepted: readonly string[],
  wordLimit: number | null,
): Mark {
  const answer = normalisedAnswer(given);
  if (wordLimit !== null && wordCount(answer) > wordLimit)
    return { right: false, reason: { kind: "word_limit", limit: wordLimit } };
  return { right: answerMatches(answer, accepted), reason: null };
}

export type MarkedQuestion = {
  readonly number: number;
  /** The Student's answer as saved, or null when they gave none. */
  readonly answer: string | null;
  readonly right: boolean;
  readonly reason: WrongReason | null;
};

function limitOf(group: QuestionGroup): number | null {
  return "wordLimit" in group ? (group.wordLimit ?? null) : null;
}

const UNANSWERED: Mark = { right: false, reason: null };

type GroupQuestion = QuestionGroup["questions"][number];

/** A question with its group and its mark, as a Result shows it. */
export type MarkedInGroup = {
  readonly group: QuestionGroup;
  readonly question: GroupQuestion;
  readonly marked: MarkedQuestion;
};

/**
 * A "choose two" question's numbers (README 7.3; ticket 05): each is one mark, right when its
 * letter is one of the correct options and was not already picked for an earlier number, so the
 * order does not matter and one letter never counts twice.
 */
function markPicks(
  group: QuestionGroup,
  question: GroupQuestion,
  answers: Readonly<Record<number, string>>,
): readonly MarkedInGroup[] {
  const picks = numbersOf(group, question).map((number) => ({
    number,
    answer: answers[number] ?? null,
  }));
  return picks.map(({ number, answer }, index) => {
    const before = picks.slice(0, index).map((pick) => pick.answer);
    const right = answer !== null && question.answers.includes(answer) && !before.includes(answer);
    return { group, question, marked: { number, answer, right, reason: null } };
  });
}

/** Every question of a Reading or Listening Test, in order, with its group and its mark. */
export function markGroups(
  test: TestFile,
  answers: Readonly<Record<number, string>>,
): readonly MarkedInGroup[] {
  return groupsOf(test).flatMap((group) =>
    group.questions.flatMap((question) => {
      if (numbersOf(group, question).length > 1) return markPicks(group, question, answers);
      const answer = answers[question.number] ?? null;
      const mark =
        answer === null ? UNANSWERED : markAnswer(answer, question.answers, limitOf(group));
      return [{ group, question, marked: { number: question.number, answer, ...mark } }];
    }),
  );
}

/** Every question of a Reading or Listening Test, in order, marked against the answers given. */
export function markAnswers(
  test: TestFile,
  answers: Readonly<Record<number, string>>,
): readonly MarkedQuestion[] {
  return markGroups(test, answers).map((item) => item.marked);
}
