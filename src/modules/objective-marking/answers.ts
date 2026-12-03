import { groupsOf, type TestFile } from "@/lib/test-format";

/**
 * Marking Reading and Listening by fixed rules (spec, Marking Reading and Listening; no AI). An
 * answer is right when, trimmed, with spaces collapsed, in lower case and without one final full
 * stop, it equals one of the accepted answers treated the same way. An accepted answer may mark
 * optional words in brackets, "(the) library", so both forms are accepted. The word limit of a
 * gap is ticket 21's.
 */

/** An answer as it is compared: trimmed, spaces collapsed, lower case, no final full stop. */
export function normalisedAnswer(text: string): string {
  return text.trim().replace(/\s+/g, " ").toLowerCase().replace(/\.$/, "").trim();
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

export type MarkedQuestion = {
  readonly number: number;
  /** The Student's answer as saved, or null when they gave none. */
  readonly answer: string | null;
  readonly right: boolean;
};

/** Every question of a Reading or Listening Test, in order, marked against the answers given. */
export function markAnswers(
  test: TestFile,
  answers: Readonly<Record<number, string>>,
): readonly MarkedQuestion[] {
  return groupsOf(test).flatMap((group) =>
    group.questions.map((question) => {
      const answer = answers[question.number] ?? null;
      const right = answer !== null && answerMatches(answer, question.answers);
      return { number: question.number, answer, right };
    }),
  );
}
