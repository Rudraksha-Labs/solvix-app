import type { QuestionGroup, QuestionType, ReadingTest } from "@/lib/test-format";

/**
 * The Test as the browser receives it during an Attempt (story 85; spec, Taking a test): built
 * field by field from what the screen shows, so accepted answers, explanations, `whyNot` reasons,
 * the paragraph where an answer is found (`source`) and Model Answers are never in it. Only the
 * Release 1 Question Types' fields are carried: a Test using a later one is never published.
 * A Matching Headings question names the paragraph it is about (ticket 22): its own prompt already
 * says it ("Paragraph C"), so it gives nothing away, and the screen uses it to find the paragraph.
 */

export type SheetChoice = { readonly id: string; readonly text: string };

export type SheetQuestion = {
  readonly number: number;
  /** The question's prompt; null where the gap is in the group's text. */
  readonly prompt: string | null;
  /** A Multiple Choice question's options; null for other Question Types. */
  readonly options: readonly SheetChoice[] | null;
  /** The letter of the paragraph a Matching Headings question is about; null for other types. */
  readonly paragraph: string | null;
};

export type SheetGroup = {
  readonly type: QuestionType;
  readonly instruction: string;
  readonly wordLimit: number | null;
  /** A summary's text with its gaps written as {n}. */
  readonly text: string | null;
  readonly headings: readonly SheetChoice[] | null;
  readonly wordList: readonly SheetChoice[] | null;
  readonly questions: readonly SheetQuestion[];
};

export type SheetPassage = {
  readonly title: string;
  readonly paragraphs: readonly { readonly letter: string | null; readonly text: string }[];
  readonly groups: readonly SheetGroup[];
};

export type ReadingSheet = {
  readonly module: "reading";
  readonly passages: readonly SheetPassage[];
};

type ChoiceLike = { readonly id: string; readonly text?: string | undefined };

function choices(list: readonly ChoiceLike[] | undefined): readonly SheetChoice[] | null {
  if (list === undefined) return null;
  return list.map((item) => ({ id: item.id, text: item.text ?? item.id }));
}

function sheetQuestion(
  question: QuestionGroup["questions"][number],
  paragraph: string | null,
): SheetQuestion {
  return {
    number: question.number,
    prompt: "prompt" in question ? question.prompt : null,
    options: "options" in question ? choices(question.options) : null,
    paragraph,
  };
}

/** A group's questions; only a Matching Headings question names its paragraph (its `source`). */
function sheetQuestions(group: QuestionGroup): readonly SheetQuestion[] {
  if (group.type === "matching_headings")
    return group.questions.map((question) => sheetQuestion(question, question.source));
  return group.questions.map((question) => sheetQuestion(question, null));
}

function sheetGroup(group: QuestionGroup): SheetGroup {
  return {
    type: group.type,
    instruction: group.instruction,
    wordLimit: "wordLimit" in group ? (group.wordLimit ?? null) : null,
    text: "text" in group ? group.text : null,
    headings: "headings" in group ? choices(group.headings) : null,
    wordList: "wordList" in group ? choices(group.wordList) : null,
    questions: sheetQuestions(group),
  };
}

/** A Reading Test as the browser may see it while the Attempt runs. */
export function readingSheet(test: ReadingTest): ReadingSheet {
  return {
    module: "reading",
    passages: test.reading.passages.map((passage) => ({
      title: passage.title,
      paragraphs: passage.paragraphs.map((item) => ({
        letter: item.letter ?? null,
        text: item.text,
      })),
      groups: passage.groups.map(sheetGroup),
    })),
  };
}
