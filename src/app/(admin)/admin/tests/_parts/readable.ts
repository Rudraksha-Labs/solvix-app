import {
  QUESTION_TYPE_NAMES,
  type Choice,
  type QuestionGroup,
  type Recording,
  type TestFile,
} from "@/lib/test-format";

/**
 * A Test's content as its page shows it to an Admin (ticket 18): every passage, part or task in
 * order, and under each question its accepted answers, its explanation ("Why this is right"),
 * where the answer is found and each wrong choice's reason ("Why your answer is wrong", the
 * `whyNot`). Everything is plain text, shown as typed.
 */

export type ReadableChoice = {
  readonly id: string;
  readonly text: string;
  readonly correct: boolean;
  readonly whyNot: string | null;
};

export type ReadableQuestion = {
  readonly number: number;
  readonly prompt: string | null;
  readonly choices: readonly ReadableChoice[];
  readonly answers: readonly string[];
  readonly explanation: string | null;
  readonly source: string | null;
  /** Reasons given for wrong fixed answers (TRUE, FALSE, NOT GIVEN…), "choice: reason". */
  readonly whyNot: readonly string[];
};

export type ReadableGroup = {
  readonly heading: string;
  readonly instruction: string;
  /** The group's own text: the summary, the table's rows, the flow-chart's steps, the limits. */
  readonly lines: readonly string[];
  /** The headings, options or word list the questions choose from. */
  readonly choices: readonly ReadableChoice[];
  readonly image: string | null;
  readonly questions: readonly ReadableQuestion[];
};

export type ReadableSection = {
  readonly heading: string;
  readonly paragraphs: readonly { readonly letter: string | null; readonly text: string }[];
  readonly recording: string | null;
  readonly image: string | null;
  readonly facts: readonly string[];
  readonly modelAnswer: string | null;
  readonly groups: readonly ReadableGroup[];
};

const EMPTY: Omit<ReadableSection, "heading"> = {
  paragraphs: [],
  recording: null,
  image: null,
  facts: [],
  modelAnswer: null,
  groups: [],
};

/** A recording in words: its file, or its YouTube video. */
export function recordingWords(recording: Recording | undefined): string | null {
  if (recording?.audio !== undefined) return `Audio file ${recording.audio}`;
  if (recording?.youtube !== undefined) return `YouTube video ${recording.youtube}`;
  return null;
}

function listed(choices: readonly Choice[], answers: readonly string[]): ReadableChoice[] {
  return choices.map((choice) => ({
    id: choice.id,
    text: choice.text ?? "",
    correct: answers.includes(choice.id),
    whyNot: choice.whyNot ?? null,
  }));
}

type AnyQuestion = QuestionGroup["questions"][number];

function questionOf(question: AnyQuestion): ReadableQuestion {
  const options = "options" in question ? question.options : [];
  const reasons = "whyNot" in question ? Object.entries(question.whyNot ?? {}) : [];
  return {
    number: question.number,
    prompt: "prompt" in question ? question.prompt : null,
    choices: listed(options, question.answers),
    answers: question.answers,
    explanation: question.explanation ?? null,
    source: question.source ?? null,
    whyNot: reasons.map(([choice, reason]) => `${choice}: ${reason}`),
  };
}

function groupLines(group: QuestionGroup): string[] {
  const limit =
    "wordLimit" in group && group.wordLimit !== undefined
      ? [`No more than ${String(group.wordLimit)} words for each answer.`]
      : [];
  if (group.type === "summary_completion") return [group.text, ...limit];
  if (group.type === "table_completion")
    return [group.table.head, ...group.table.rows].map((row) => row.join(" | ")).concat(limit);
  if (group.type === "flow_chart_completion")
    return group.steps.map((step, index) => `${String(index + 1)}. ${step}`).concat(limit);
  return limit;
}

function groupChoices(group: QuestionGroup): ReadableChoice[] {
  const answers = group.questions.flatMap((question) => question.answers);
  if (group.type === "matching_headings") return listed(group.headings, answers);
  if ("options" in group) return listed(group.options, answers);
  return "wordList" in group && group.wordList !== undefined ? listed(group.wordList, answers) : [];
}

function numbers(group: QuestionGroup): string {
  const all = group.questions.map((question) => question.number);
  const first = Math.min(...all);
  const last = Math.max(...all);
  return first === last
    ? `Question ${String(first)}`
    : `Questions ${String(first)} to ${String(last)}`;
}

function groupOf(group: QuestionGroup): ReadableGroup {
  return {
    heading: `${numbers(group)}: ${QUESTION_TYPE_NAMES[group.type]}`,
    instruction: group.instruction,
    lines: groupLines(group),
    choices: groupChoices(group),
    image: "image" in group ? group.image : null,
    questions: group.questions.map(questionOf),
  };
}

/** A Listening answer's place is a time in the recording (ticket 26; decision 111, no transcript). */
function atTimes(group: ReadableGroup): ReadableGroup {
  return {
    ...group,
    questions: group.questions.map((question) => ({
      ...question,
      source: question.source === null ? null : `At ${question.source} in the recording`,
    })),
  };
}

function speakingSections(test: Extract<TestFile, { module: "speaking" }>): ReadableSection[] {
  return test.speaking.parts.map((part) => {
    const heading = `Part ${String(part.part)}`;
    if (part.part !== 2)
      return {
        ...EMPTY,
        heading,
        paragraphs: part.questions.map((question) => ({ letter: null, text: question.text })),
      };
    const card = [part.cueCard.topic, ...part.cueCard.points, part.cueCard.closing ?? ""];
    return {
      ...EMPTY,
      heading,
      paragraphs: card.filter((line) => line !== "").map((text) => ({ letter: null, text })),
      recording: recordingWords(part.recording),
      modelAnswer: part.modelAnswer ?? null,
    };
  });
}

/** The Test's content, section by section, as its page shows it. */
export function readableTest(test: TestFile): readonly ReadableSection[] {
  if (test.module === "reading")
    return test.reading.passages.map((passage, index) => ({
      ...EMPTY,
      heading: `Passage ${String(index + 1)}: ${passage.title}`,
      paragraphs: passage.paragraphs.map((item) => ({
        letter: item.letter ?? null,
        text: item.text,
      })),
      groups: passage.groups.map(groupOf),
    }));
  if (test.module === "listening")
    return test.listening.parts.map((part, index) => ({
      ...EMPTY,
      heading: `Part ${String(index + 1)}`,
      recording: recordingWords(part.recording),
      groups: part.groups.map(groupOf).map(atTimes),
    }));
  if (test.module === "writing")
    return test.writing.tasks.map((task) => ({
      ...EMPTY,
      heading: `Task ${String(task.task)}`,
      paragraphs: [{ letter: null, text: task.text }],
      image: task.image ?? null,
      facts: [`At least ${String(task.minWords)} words.`],
      modelAnswer: task.modelAnswer,
    }));
  return speakingSections(test);
}
