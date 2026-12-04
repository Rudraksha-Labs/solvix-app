/**
 * Matching Headings (ticket 22; story 94): which paragraph each heading went to, and what choosing
 * a heading changes. A heading goes to one paragraph, as in the exam: chosen for another, it moves
 * there and the paragraph it left has none. Plain code, tested on its own.
 */

export type HeadingQuestion = { readonly number: number; readonly paragraph: string | null };
export type HeadingPlace = { readonly number: number; readonly place: string };
export type HeadingChange = { readonly number: number; readonly value: string };
type Answers = Readonly<Record<number, string>>;

/** "paragraph C", or "question 7" where a question has no paragraph letter. */
function placeOf(question: HeadingQuestion): string {
  return question.paragraph === null
    ? `question ${String(question.number)}`
    : `paragraph ${question.paragraph}`;
}

/** Each heading used, with the paragraphs it went to. */
export function headingUse(
  questions: readonly HeadingQuestion[],
  answers: Answers,
): ReadonlyMap<string, readonly HeadingPlace[]> {
  const use = new Map<string, HeadingPlace[]>();
  for (const question of questions) {
    const heading = answers[question.number] ?? "";
    if (heading === "") continue;
    use.set(heading, [
      ...(use.get(heading) ?? []),
      { number: question.number, place: placeOf(question) },
    ]);
  }
  return use;
}

/** The other questions holding this heading now. */
function holders(
  number: number,
  heading: string,
  questions: readonly HeadingQuestion[],
  answers: Answers,
): readonly HeadingQuestion[] {
  if (heading === "") return [];
  return questions.filter((q) => q.number !== number && answers[q.number] === heading);
}

/** The answers to save when a paragraph is given a heading (or none): the heading moves. */
export function headingChanges(
  number: number,
  heading: string,
  questions: readonly HeadingQuestion[],
  answers: Answers,
): readonly HeadingChange[] {
  const cleared = holders(number, heading, questions, answers).map((q) => ({
    number: q.number,
    value: "",
  }));
  return [...cleared, { number, value: heading }];
}

/** Where a heading chosen now came from, or null when it was not used elsewhere. */
export function movedFrom(
  number: number,
  heading: string,
  questions: readonly HeadingQuestion[],
  answers: Answers,
): string | null {
  const from = holders(number, heading, questions, answers)[0];
  return from === undefined ? null : placeOf(from);
}
