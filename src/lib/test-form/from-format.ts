import type {
  ListeningTest,
  QuestionGroup,
  ReadingTest,
  TestFile,
  WritingTest,
} from "@/lib/test-format";

import { groupRanges, textWithOwnGaps } from "./numbers";
import { toTestFile, type FormatValue } from "./to-format";
import {
  FORM_TYPES,
  type FormType,
  type Work,
  type WorkGroup,
  type WorkPart,
  type WorkQuestion,
} from "./work";

/**
 * A Test of the Question Bank as the form's work, to edit it (story 224; "Editing a published
 * Test follows the version rule of ticket 18"). Only when it comes back unchanged: a Test using a
 * Question Type the form adds in Release 3, a word list, "choose two", Speaking, or ids written
 * other than the form writes them, is not opened in the form (null), so nothing is lost.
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

/** A group's fields beyond its type, instruction, word limit and questions. */
function extrasIn(
  group: QuestionGroup,
): Omit<WorkGroup, "type" | "instruction" | "wordLimit" | "questions"> {
  return {
    text: "text" in group ? group.text : "",
    headings: "headings" in group ? textsOf(group.headings) : [],
    options: "options" in group ? textsOf(group.options) : [],
    optionsReusable:
      "optionsReusable" in group && group.optionsReusable !== undefined
        ? group.optionsReusable
        : null,
    image: "image" in group ? group.image : "",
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

const top = (test: TestFile) => ({ kind: test.kind, title: test.title, minutes: test.minutes });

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

function listeningIn(test: ListeningTest): Work | null {
  const parts = test.listening.parts.map((part) => {
    const groups = groupsIn(part.groups);
    const { audio = "", youtube = "" } = part.recording;
    const source: WorkPart["recording"]["source"] =
      part.recording.audio === undefined ? "youtube" : "audio";
    return groups === null ? null : { recording: { source, audio, youtube }, groups };
  });
  if (!parts.every((part) => part !== null)) return null;
  const { checkMinutes } = test.listening;
  return { module: "listening", ...top(test), checkMinutes, parts };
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

/** Summaries keep their gaps as the group's own, so groups can move without rewriting them. */
function withOwnGaps(work: Work): Work {
  if (work.module === "writing") return work;
  const ranges = groupRanges(work);
  const own = <S extends { readonly groups: readonly WorkGroup[] }>(section: S, at: number): S => ({
    ...section,
    groups: section.groups.map((group, index) => ({
      ...group,
      text: textWithOwnGaps(group.text, ranges[at]?.[index]?.from ?? 1),
    })),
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

/** The Test as work for the form; null when the form cannot hold it unchanged. */
export function fromTestFile(test: TestFile): Work | null {
  const made = workOf(test);
  if (made === null) return null;
  const work = withOwnGaps(made);
  const back: FormatValue = toTestFile(work);
  return sameValue(back, { ...test, format: 2 }) ? work : null;
}
