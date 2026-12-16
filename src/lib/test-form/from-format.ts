import type {
  ListeningTest,
  QuestionGroup,
  ReadingTest,
  TestFile,
  WritingTest,
} from "@/lib/test-format";

import { groupRanges, textWithOwnGaps } from "./numbers";
import { toTestFile, type FormatValue } from "./to-format";
import { FORM_TYPES, type FormType, type Work, type WorkGroup, type WorkQuestion } from "./work";

/**
 * A Test of the Question Bank as the form's work, to edit it (story 224; "Editing a published
 * Test follows the version rule of ticket 18"). Only when it comes back unchanged: a Test using
 * Matching Sentence Endings (Release 3), Speaking, or ids written other than the form writes them,
 * is not opened in the form (null), so nothing is lost; a Listening Test's times can then still be
 * changed on their own (spec story 29).
 */

type AnyQuestion = QuestionGroup["questions"][number];

function isFormType(type: QuestionGroup["type"]): type is FormType {
  return FORM_TYPES.some((allowed) => allowed === type);
}

function promptOf(question: AnyQuestion): string {
  return "prompt" in question ? question.prompt : "";
}

function optionsOf(question: AnyQuestion): WorkQuestion["options"] {
  if (!("options" in question)) return [];
  return question.options.map((option) => ({
    text: option.text ?? "",
    whyNot: option.whyNot ?? "",
  }));
}

function questionIn(question: AnyQuestion): WorkQuestion {
  return {
    prompt: promptOf(question),
    options: optionsOf(question),
    answers: [...question.answers],
    explanation: question.explanation ?? "",
    source: question.source ?? "",
    whyNot: "whyNot" in question && question.whyNot !== undefined ? { ...question.whyNot } : {},
  };
}

const textsOf = (items: readonly { readonly text?: string | undefined }[]): string[] =>
  items.map((item) => item.text ?? "");

type Extras = Omit<WorkGroup, "type" | "instruction" | "wordLimit" | "questions">;

/** "Choose two", a word list, a table and a flow chart (tickets 05 to 07). */
function laterIn(group: QuestionGroup): Pick<Extras, "choose" | "wordList" | "table" | "steps"> {
  return {
    choose: group.type === "multiple_choice" ? (group.choose ?? 1) : 1,
    wordList: "wordList" in group ? textsOf(group.wordList ?? []) : [],
    table:
      "table" in group && typeof group.table === "object"
        ? { head: [...group.table.head], rows: group.table.rows.map((row) => [...row]) }
        : { head: [], rows: [] },
    steps: "steps" in group && Array.isArray(group.steps) ? [...group.steps] : [],
  };
}

/** A group's fields beyond its type, instruction, word limit and questions. */
function extrasIn(group: QuestionGroup): Extras {
  return {
    text: "text" in group ? group.text : "",
    headings: "headings" in group ? textsOf(group.headings) : [],
    options: "options" in group ? textsOf(group.options) : [],
    optionsReusable:
      "optionsReusable" in group && group.optionsReusable !== undefined
        ? group.optionsReusable
        : null,
    image: "image" in group ? group.image : "",
    ...laterIn(group),
  };
}

function groupIn(group: QuestionGroup): WorkGroup | null {
  if (!isFormType(group.type)) return null;
  return {
    type: group.type,
    instruction: group.instruction,
    wordLimit: "wordLimit" in group && group.wordLimit !== undefined ? group.wordLimit : null,
    ...extrasIn(group),
    questions: group.questions.map(questionIn),
  };
}

function groupsIn(groups: readonly QuestionGroup[]): WorkGroup[] | null {
  const made = groups.map(groupIn);
  return made.every((group) => group !== null) ? made : null;
}

const top = (test: TestFile) => ({
  kind: test.kind,
  title: test.title,
  minutes: test.module === "listening" ? null : test.minutes,
});

function readingIn(test: ReadingTest): Work | null {
  const passages = test.reading.passages.map((passage) => {
    const groups = groupsIn(passage.groups);
    return groups === null
      ? null
      : { title: passage.title, paragraphs: passage.paragraphs.map((item) => item.text), groups };
  });
  if (!passages.every((passage) => passage !== null)) return null;
  return { module: "reading", ...top(test), passages };
}

/** The question numbers a part's groups hold. */
function numbersOfPart(part: ListeningTest["listening"]["parts"][number]): number[] {
  return part.groups.flatMap((group) => group.questions.map((question) => question.number));
}

/** An Express Mock's first question number, kept when it is not 1 (decision 210). */
function keptFirst(test: ListeningTest): { readonly firstNumber?: number } {
  const first = Math.min(...test.listening.parts.flatMap(numbersOfPart));
  return test.kind === "express" && Number.isFinite(first) && first > 1
    ? { firstNumber: first }
    : {};
}

function listeningIn(test: ListeningTest): Work | null {
  const parts = test.listening.parts.map((part) => {
    const groups = groupsIn(part.groups);
    return groups === null ? null : { from: part.from, to: part.to, groups };
  });
  if (!parts.every((part) => part !== null)) return null;
  const { audio = "", youtube = "" } = test.listening.recording;
  const source = audio === "" ? ("youtube" as const) : ("audio" as const);
  const recording = { source, audio, youtube };
  return { module: "listening", ...top(test), minutes: null, ...keptFirst(test), recording, parts };
}

function writingIn(test: WritingTest): Work {
  const tasks = test.writing.tasks.map((task) => ({
    task: task.task,
    text: task.text,
    image: task.image ?? "",
    minWords: task.minWords,
    modelAnswer: task.modelAnswer,
  }));
  return { module: "writing", ...top(test), tasks };
}

/** A group's text, table cells and steps with its own gaps `{#k}`. */
function ownGapsIn(group: WorkGroup, from: number): WorkGroup {
  const own = (text: string): string => textWithOwnGaps(text, from);
  return {
    ...group,
    text: own(group.text),
    table: { head: group.table.head.map(own), rows: group.table.rows.map((row) => row.map(own)) },
    steps: group.steps.map(own),
  };
}

/** Summaries, tables and flow charts keep their gaps as the group's own, so groups can move. */
function withOwnGaps(work: Work): Work {
  if (work.module === "writing") return work;
  const ranges = groupRanges(work);
  const own = <S extends { readonly groups: readonly WorkGroup[] }>(section: S, at: number): S => ({
    ...section,
    groups: section.groups.map((group, index) => ownGapsIn(group, ranges[at]?.[index]?.from ?? 1)),
  });
  if (work.module === "reading") return { ...work, passages: work.passages.map(own) };
  return { ...work, parts: work.parts.map(own) };
}

function workOf(test: TestFile): Work | null {
  if (test.module === "reading") return readingIn(test);
  if (test.module === "listening") return listeningIn(test);
  if (test.module === "writing") return writingIn(test);
  return null;
}

function sameList(first: readonly unknown[], second: unknown): boolean {
  if (!Array.isArray(second) || first.length !== second.length) return false;
  return first.every((item, index) => sameValue(item, second[index]));
}

/** Whether two values of the format are the same, field for field, in any order. */
export function sameValue(first: unknown, second: unknown): boolean {
  if (Array.isArray(first)) return sameList(first, second);
  if (Array.isArray(second)) return false;
  if (typeof first !== "object" || typeof second !== "object" || first === null || second === null)
    return first === second;
  const keys = Object.keys(first);
  if (keys.length !== Object.keys(second).length) return false;
  return keys.every((key) => sameValue(Reflect.get(first, key), Reflect.get(second, key)));
}

/**
 * The value with what the format takes as said left out: `"choose": 1` on a group means the same
 * as no `choose`, and the form writes none. A file that writes it is still held (16 December
 * 2026: such a Test could not be opened in the form).
 */
function withoutDefaults(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(withoutDefaults);
  if (typeof value !== "object" || value === null) return value;
  return Object.fromEntries(
    Object.entries(value)
      .filter(([key, item]) => !(key === "choose" && item === 1))
      .map(([key, item]: [string, unknown]) => [key, withoutDefaults(item)]),
  );
}

/** The Test as work for the form; null when the form cannot hold it unchanged. */
export function fromTestFile(test: TestFile): Work | null {
  const made = workOf(test);
  if (made === null) return null;
  const work = withOwnGaps(made);
  const back: FormatValue = toTestFile(work);
  return sameValue(back, withoutDefaults({ ...test, format: 2 })) ? work : null;
}
