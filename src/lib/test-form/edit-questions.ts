import { changeGroup, shiftedAnswer, type GroupAt } from "./edit-groups";
import type { SectionMove } from "./edit-sections";
import { changeAt, copyAt, moveAt, removeAt } from "./list";
import { LETTERS, letterAt, ownGap } from "./numbers";
import { newQuestion } from "./shapes";
import type { Work, WorkChoice, WorkGroup, WorkQuestion } from "./work";

/**
 * Changing questions (stories 218 and 224): add, copy, move and remove a question, change its
 * fields, its options and their "Why your answer is wrong", its correct answer and its accepted
 * answers. A summary's question is its gap: adding one writes the gap at the end of the text,
 * removing one takes its gap out, and the gaps after it follow.
 */

export type QuestionAt = GroupAt & { readonly question: number };

const OWN_GAP = /\{#(\d+)\}/g;

/** The summary's text without the k-th gap, the later gaps moved up one. */
function textWithout(text: string, k: number): string {
  const without = text
    .split(ownGap(k))
    .join("")
    .replace(OWN_GAP, (whole, own: string) => (Number(own) > k ? ownGap(Number(own) - 1) : whole))
    .replace(/ {2,}/g, " ");
  const start = text.startsWith(" ") ? without : without.trimStart();
  return text.endsWith(" ") ? start : start.trimEnd();
}

/** The words with a gap added at the end, a space before it. */
function withGapAtEnd(text: string, k: number): string {
  const space = text === "" || text.endsWith(" ") ? "" : " ";
  return `${text}${space}${ownGap(k)}`;
}

/** A table with a gap at the end of its last cell (ticket 07); a row is added when it has none. */
function tableWithGap(table: WorkGroup["table"], k: number): WorkGroup["table"] {
  const columns = Math.max(table.head.length, 1);
  const rows = table.rows.length === 0 ? [Array.from({ length: columns }, () => "")] : table.rows;
  const last = rows.length - 1;
  return {
    head: table.head,
    rows: rows.map((row, index) =>
      index === last
        ? row.map((cell, at) => (at === row.length - 1 ? withGapAtEnd(cell, k) : cell))
        : row,
    ),
  };
}

/** A gap for the k-th question, at the end of the group's text, table or last step. */
function withGap(group: WorkGroup, k: number): WorkGroup {
  if (group.type === "summary_completion") return { ...group, text: withGapAtEnd(group.text, k) };
  if (group.type === "table_completion") return { ...group, table: tableWithGap(group.table, k) };
  if (group.type !== "flow_chart_completion") return group;
  const steps = group.steps.length === 0 ? [""] : group.steps;
  return { ...group, steps: changeAt(steps, steps.length - 1, (step) => withGapAtEnd(step, k)) };
}

/**
 * A new question at the end of the group; for a summary, a table or a flow chart, its gap at the
 * end of the text, the last cell or the last step.
 */
export function addQuestion(work: Work, at: GroupAt): Work {
  return changeGroup(work, at, (group) => {
    const questions = [...group.questions, newQuestion(group.type)];
    return withGap({ ...group, questions }, questions.length);
  });
}

/** The Question Types whose gaps sit in the group's own text, so questions keep their order. */
const IN_TEXT: ReadonlySet<WorkGroup["type"]> = new Set([
  "summary_completion",
  "table_completion",
  "flow_chart_completion",
]);

const movable = (group: WorkGroup): boolean => !IN_TEXT.has(group.type);

export function copyQuestion(work: Work, at: QuestionAt): Work {
  return changeGroup(work, at, (group) =>
    movable(group) ? { ...group, questions: copyAt(group.questions, at.question) } : group,
  );
}

export function moveQuestion(work: Work, at: QuestionAt, by: SectionMove): Work {
  return changeGroup(work, at, (group) =>
    movable(group) ? { ...group, questions: moveAt(group.questions, at.question, by) } : group,
  );
}

export function removeQuestion(work: Work, at: QuestionAt): Work {
  return changeGroup(work, at, (group) => {
    const questions = removeAt(group.questions, at.question);
    if (movable(group)) return { ...group, questions };
    const without = (text: string): string => textWithout(text, at.question + 1);
    return {
      ...group,
      questions,
      text: without(group.text),
      table: {
        head: group.table.head.map(without),
        rows: group.table.rows.map((row) => row.map(without)),
      },
      steps: group.steps.map(without),
    };
  });
}

/** Changes the question itself. */
export function changeQuestion(
  work: Work,
  at: QuestionAt,
  change: (question: WorkQuestion) => WorkQuestion,
): Work {
  return changeGroup(work, at, (group) => ({
    ...group,
    questions: changeAt(group.questions, at.question, change),
  }));
}

export type QuestionFields = Partial<Pick<WorkQuestion, "prompt" | "explanation" | "source">>;

export function changeQuestionFields(work: Work, at: QuestionAt, fields: QuestionFields): Work {
  return changeQuestion(work, at, (question) => ({ ...question, ...fields }));
}

/**
 * The correct answer of a question with one: an option's letter, TRUE / FALSE / NOT GIVEN, or a
 * heading's numeral. A reason written for the correct choice of three is dropped (README 7.2).
 */
export function chooseAnswer(work: Work, at: QuestionAt, answer: string): Work {
  return changeQuestion(work, at, (question) => ({
    ...question,
    answers: [answer],
    whyNot: Object.fromEntries(Object.entries(question.whyNot).filter(([key]) => key !== answer)),
  }));
}

/**
 * A "choose two" question's correct options (ticket 05): the letter added, or taken off when it
 * is there; never more than `most`; kept in the options' order.
 */
export function toggleAnswer(work: Work, at: QuestionAt, letter: string, most: number): Work {
  return changeQuestion(work, at, (question) => {
    const has = question.answers.includes(letter);
    if (!has && question.answers.length >= most) return question;
    const answers = has
      ? question.answers.filter((item) => item !== letter)
      : [...question.answers, letter].sort();
    const whyNot = Object.fromEntries(
      Object.entries(question.whyNot).filter(([key]) => !answers.includes(key)),
    );
    return { ...question, answers, whyNot };
  });
}

/** A Matching Headings question: its paragraph, which is also its prompt ("Paragraph C"). */
export function chooseParagraph(work: Work, at: QuestionAt, letter: string): Work {
  return changeQuestion(work, at, (question) => ({
    ...question,
    source: letter,
    prompt: letter === "" ? "" : `Paragraph ${letter}`,
  }));
}

/** Why a wrong choice of three is wrong (TRUE, FALSE, NOT GIVEN, YES, NO). */
export function changeWhyNot(work: Work, at: QuestionAt, choice: string, reason: string): Work {
  return changeQuestion(work, at, (question) => ({
    ...question,
    whyNot: { ...question.whyNot, [choice]: reason },
  }));
}

export const OPTIONS_MIN = 3;
export const OPTIONS_MAX = 6;

export function addOption(work: Work, at: QuestionAt): Work {
  return changeQuestion(work, at, (question) =>
    question.options.length >= OPTIONS_MAX
      ? question
      : { ...question, options: [...question.options, { text: "", whyNot: "" }] },
  );
}

export function changeOption(
  work: Work,
  at: QuestionAt,
  index: number,
  change: Partial<WorkChoice>,
): Work {
  return changeQuestion(work, at, (question) => ({
    ...question,
    options: changeAt(question.options, index, (option) => ({ ...option, ...change })),
  }));
}

/** Removes an option; the correct answer follows its option, or is cleared with it. */
export function removeOption(work: Work, at: QuestionAt, index: number): Work {
  return changeQuestion(work, at, (question) =>
    question.options.length <= OPTIONS_MIN
      ? question
      : {
          ...question,
          options: removeAt(question.options, index),
          answers: question.answers.flatMap((answer) =>
            shiftedAnswer(answer, index, letterAt, (id) => LETTERS.indexOf(id)),
          ),
        },
  );
}

/** One way to write an answer: spaces trimmed and joined, as a Student's answer is compared. */
export function tidyAnswer(answer: string): string {
  return answer.trim().replace(/\s+/g, " ");
}

export type AddAnswer = { readonly work: Work; readonly outcome: "added" | "empty" | "twice" };

/** Adds an accepted answer; an empty one, or one already there (capitals aside), is not added. */
export function addAnswer(
  work: Work,
  at: QuestionAt,
  typed: string,
  question: WorkQuestion,
): AddAnswer {
  const answer = tidyAnswer(typed);
  if (answer === "") return { work, outcome: "empty" };
  if (question.answers.some((given) => given.toLowerCase() === answer.toLowerCase()))
    return { work, outcome: "twice" };
  return {
    work: changeQuestion(work, at, (found) => ({ ...found, answers: [...found.answers, answer] })),
    outcome: "added",
  };
}

export function removeAnswer(work: Work, at: QuestionAt, index: number): Work {
  return changeQuestion(work, at, (question) => ({
    ...question,
    answers: removeAt(question.answers, index),
  }));
}
