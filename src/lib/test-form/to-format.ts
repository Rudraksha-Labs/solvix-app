import { groupRanges, letterAt, romanAt, textWithNumbers, type GroupRange } from "./numbers";
import type {
  ListeningWork,
  ReadingWork,
  Work,
  WorkGroup,
  WorkPart,
  WorkPassage,
  WorkQuestion,
  WorkTask,
  WritingWork,
} from "./work";

/**
 * The work as a value of the Standard Test Format (ADR 0009: the form produces a value the same
 * schema checks as an import). Numbers, letters and ids follow the order; an optional field left
 * empty is left out; a required one left empty stays empty, so the format names it.
 */

export type FormatValue = Readonly<Record<string, unknown>>;

/** The field, when it has something in it; nothing otherwise. */
function filled(key: string, value: string): FormatValue {
  return value.trim() === "" ? {} : { [key]: value };
}

function whyNotOf(question: WorkQuestion): FormatValue {
  const reasons = Object.entries(question.whyNot).filter(([, reason]) => reason.trim() !== "");
  return reasons.length === 0 ? {} : { whyNot: Object.fromEntries(reasons) };
}

function optionsOf(question: WorkQuestion): FormatValue {
  return {
    options: question.options.map((option, index) => ({
      id: letterAt(index),
      text: option.text,
      ...filled("whyNot", option.whyNot),
    })),
  };
}

/** The Question Types whose questions say why a wrong choice is wrong, by the choice. */
const REASONED: ReadonlySet<WorkGroup["type"]> = new Set([
  "true_false_not_given",
  "yes_no_not_given",
  "matching_information",
  "matching_features",
]);

/** The fields of a question of this type, beyond its number and answers. */
function ownFields(type: WorkGroup["type"], question: WorkQuestion): FormatValue {
  if (type === "summary_completion") return {};
  const prompt = { prompt: question.prompt };
  if (type === "multiple_choice") return { ...prompt, ...optionsOf(question) };
  if (REASONED.has(type)) return { ...prompt, ...whyNotOf(question) };
  return prompt;
}

function questionOut(group: WorkGroup, question: WorkQuestion, number: number): FormatValue {
  const source =
    group.type === "matching_headings"
      ? { source: question.source }
      : filled("source", question.source);
  return {
    number,
    ...ownFields(group.type, question),
    answers: [...question.answers],
    ...filled("explanation", question.explanation),
    ...source,
  };
}

/** The Question Types with a word limit (7.8, 7.9, 7.13, 7.15). */
const LIMITED: ReadonlySet<WorkGroup["type"]> = new Set([
  "sentence_completion",
  "summary_completion",
  "short_answer",
  "diagram_label_completion",
]);

const listOf = (texts: readonly string[], id: (index: number) => string) =>
  texts.map((text, index) => ({ id: id(index), text }));

/** Matching: the list of Matching Features, and whether a letter may be used again. */
function matchingExtras(group: WorkGroup): FormatValue {
  const matching = group.type === "matching_information" || group.type === "matching_features";
  return {
    ...(matching && group.optionsReusable !== null
      ? { optionsReusable: group.optionsReusable }
      : {}),
    ...(group.type === "matching_features" ? { options: listOf(group.options, letterAt) } : {}),
  };
}

function groupExtras(group: WorkGroup, from: number): FormatValue {
  return {
    ...(LIMITED.has(group.type) && group.wordLimit !== null ? { wordLimit: group.wordLimit } : {}),
    ...(group.type === "summary_completion" ? { text: textWithNumbers(group.text, from) } : {}),
    ...(group.type === "matching_headings" ? { headings: listOf(group.headings, romanAt) } : {}),
    ...(group.type === "diagram_label_completion" ? { image: group.image } : {}),
    ...matchingExtras(group),
  };
}

function groupOut(group: WorkGroup, range: GroupRange | undefined): FormatValue {
  const from = range?.from ?? 1;
  return {
    type: group.type,
    instruction: group.instruction,
    ...groupExtras(group, from),
    questions: group.questions.map((question, index) => questionOut(group, question, from + index)),
  };
}

function groupsOut(
  groups: readonly WorkGroup[],
  ranges: readonly GroupRange[] | undefined,
): readonly FormatValue[] {
  return groups.map((group, index) => groupOut(group, ranges?.[index]));
}

function passageOut(passage: WorkPassage, ranges: readonly GroupRange[] | undefined): FormatValue {
  return {
    title: passage.title,
    paragraphs: passage.paragraphs.map((text, index) => ({ letter: letterAt(index), text })),
    groups: groupsOut(passage.groups, ranges),
  };
}

function partOut(part: WorkPart, ranges: readonly GroupRange[] | undefined): FormatValue {
  const { recording } = part;
  return {
    recording:
      recording.source === "audio" ? { audio: recording.audio } : { youtube: recording.youtube },
    groups: groupsOut(part.groups, ranges),
  };
}

function taskOut(task: WorkTask): FormatValue {
  return {
    task: task.task,
    text: task.text,
    ...filled("image", task.image),
    ...(task.minWords === null ? {} : { minWords: task.minWords }),
    modelAnswer: task.modelAnswer,
  };
}

function readingOut(work: ReadingWork): FormatValue {
  const ranges = groupRanges(work);
  return {
    reading: {
      passages: work.passages.map((passage, index) => passageOut(passage, ranges[index])),
    },
  };
}

function listeningOut(work: ListeningWork): FormatValue {
  const ranges = groupRanges(work);
  return {
    listening: {
      ...(work.checkMinutes === null ? {} : { checkMinutes: work.checkMinutes }),
      parts: work.parts.map((part, index) => partOut(part, ranges[index])),
    },
  };
}

function writingOut(work: WritingWork): FormatValue {
  return { writing: { tasks: work.tasks.map(taskOut) } };
}

function contentOut(work: Work): FormatValue {
  if (work.module === "reading") return readingOut(work);
  if (work.module === "listening") return listeningOut(work);
  return writingOut(work);
}

/** The work as the format writes a Test: what `checkTest` checks and a download holds. */
export function toTestFile(work: Work): FormatValue {
  return {
    format: 2,
    module: work.module,
    kind: work.kind,
    title: work.title,
    ...(work.minutes === null ? {} : { minutes: work.minutes }),
    ...contentOut(work),
  };
}
