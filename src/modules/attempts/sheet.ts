import {
  chooseOf,
  LISTENING_CHECK_SECONDS,
  numbersOf,
  partStretches,
  type PartStretch,
} from "@/lib/test-format";
import type {
  ListeningTest,
  QuestionGroup,
  QuestionType,
  ReadingTest,
  TestFile,
  WritingTest,
} from "@/lib/test-format";

/**
 * The Test as the browser receives it during an Attempt (story 85; spec, Taking a test): built
 * field by field from what the screen shows, so accepted answers, explanations, `whyNot` reasons,
 * the paragraph where an answer is found (`source`) and Model Answers are never in it. Only the
 * Release 1 Question Types' fields are carried: a Test using a later one is never published.
 * A matching group (ticket 07) carries the letters to choose from and whether they may be used
 * again; a wrong letter's reason (`whyNot`) never leaves the server.
 * A Matching Headings question names the paragraph it is about (ticket 22): its own prompt already
 * says it ("Paragraph C"), so it gives nothing away, and the screen uses it to find the paragraph.
 * A Listening part carries its recording (ticket 25): an audio file by a short-lived address the
 * Attempts module signs, or a YouTube video id; never the time in the recording where an answer
 * is heard.
 * A Writing task (ticket 27) carries its text, its picture by a short-lived address, and its minimum
 * words; never its Model Answer, which is shown only on the Result (story 127).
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
  /** Every number it is answered under: its own, and the next ones for "choose two" (7.3). */
  readonly numbers: readonly number[];
};

/** A table to complete (ticket 07): column titles and rows of cells, gaps written as {n}. */
export type SheetTable = {
  readonly head: readonly string[];
  readonly rows: readonly (readonly string[])[];
};

export type SheetGroup = {
  readonly type: QuestionType;
  readonly instruction: string;
  readonly wordLimit: number | null;
  /** A summary's text with its gaps written as {n}. */
  readonly text: string | null;
  readonly headings: readonly SheetChoice[] | null;
  /**
   * The letters a matching group's questions choose from (ticket 07): a Matching Features
   * group's options, or the passage's paragraph letters for Matching Information; null otherwise.
   */
  readonly letters: readonly SheetChoice[] | null;
  /** Whether a letter may be chosen for more than one question. */
  readonly lettersReusable: boolean;
  /**
   * A Diagram Label Completion group's picture (ticket 09), by a short-lived address signed for
   * this Attempt; null for other groups, or when it cannot be had.
   */
  readonly image: string | null;
  readonly wordList: readonly SheetChoice[] | null;
  /** How many options each question picks: 1, or 2 or 3 for "choose two" (ticket 05). */
  readonly choose: number;
  /** A Table Completion group's table (ticket 07); null otherwise. */
  readonly table: SheetTable | null;
  /** A Flow Chart Completion group's steps, in order (ticket 07); null otherwise. */
  readonly steps: readonly string[] | null;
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

/** Where a part starts and ends in the Test's one recording, in seconds (decision 204). */
type Stretch = { readonly from: number; readonly to: number };

/**
 * A part's recording: an audio file's short-lived address (null when it cannot be had), or a
 * video; with the stretch of it the part plays.
 */
export type SheetRecording =
  | ({ readonly kind: "audio"; readonly url: string | null } & Stretch)
  | ({ readonly kind: "youtube"; readonly videoId: string } & Stretch);

export type SheetPart = {
  readonly recording: SheetRecording;
  readonly groups: readonly SheetGroup[];
};

export type ListeningSheet = {
  readonly module: "listening";
  /** The time to check answers after the last part, in minutes. */
  /** The checking time after each part, in seconds (decision 215). */
  readonly checkSeconds: number;
  readonly parts: readonly SheetPart[];
};

/** One Writing task as the Student sees it while writing. */
export type SheetTask = {
  /** Where its answer is saved: the task's place in the Test, from 1. */
  readonly number: number;
  /** "Task 1" or "Task 2" in a Module Mock; null for an Express Mock's one task. */
  readonly name: string | null;
  readonly text: string;
  /** The picture's short-lived address; null when the task has none or it cannot be had. */
  readonly image: string | null;
  readonly minWords: number;
};

export type WritingSheet = {
  readonly module: "writing";
  readonly tasks: readonly SheetTask[];
};

export type TestSheet = ReadingSheet | ListeningSheet | WritingSheet;

type ChoiceLike = { readonly id: string; readonly text?: string | undefined };

function choices(list: readonly ChoiceLike[] | undefined): readonly SheetChoice[] | null {
  if (list === undefined) return null;
  return list.map((item) => ({ id: item.id, text: item.text ?? item.id }));
}

function sheetQuestion(
  group: QuestionGroup,
  question: QuestionGroup["questions"][number],
  paragraph: string | null,
): SheetQuestion {
  return {
    number: question.number,
    prompt: "prompt" in question ? question.prompt : null,
    options: "options" in question ? choices(question.options) : null,
    paragraph,
    numbers: numbersOf(group, question),
  };
}

/** A group's questions; only a Matching Headings question names its paragraph (its `source`). */
function sheetQuestions(group: QuestionGroup): readonly SheetQuestion[] {
  if (group.type === "matching_headings")
    return group.questions.map((question) => sheetQuestion(group, question, question.source));
  return group.questions.map((question) => sheetQuestion(group, question, null));
}

type Paragraphs = ReadingTest["reading"]["passages"][number]["paragraphs"];

/** "Paragraph C" for each lettered paragraph of the passage. */
function paragraphLetters(paragraphs: Paragraphs): readonly SheetChoice[] {
  return paragraphs.flatMap((item) =>
    item.letter === undefined ? [] : [{ id: item.letter, text: `Paragraph ${item.letter}` }],
  );
}

function lettersOf(group: QuestionGroup, paragraphs: Paragraphs): readonly SheetChoice[] | null {
  if (group.type === "matching_information") return paragraphLetters(paragraphs);
  if (group.type === "matching_features" || group.type === "map_labelling")
    return choices(group.options);
  return null;
}

const limitOf = (group: QuestionGroup): number | null =>
  "wordLimit" in group ? (group.wordLimit ?? null) : null;

/** A picture's address: a diagram's or a map's (tickets 09 and 08). */
function imageOf(group: QuestionGroup, addressOf: AddressOf): string | null {
  return group.type === "diagram_label_completion" || group.type === "map_labelling"
    ? addressOf(group.image)
    : null;
}

/** A file's short-lived address by its name in the Test folder; null when it cannot be had. */
export type AddressOf = (name: string | undefined) => string | null;

const NO_ADDRESS: AddressOf = () => null;

function sheetGroup(
  group: QuestionGroup,
  paragraphs: Paragraphs = [],
  addressOf: AddressOf = NO_ADDRESS,
): SheetGroup {
  return {
    type: group.type,
    instruction: group.instruction,
    wordLimit: limitOf(group),
    text: "text" in group ? group.text : null,
    headings: "headings" in group ? choices(group.headings) : null,
    letters: lettersOf(group, paragraphs),
    lettersReusable: "optionsReusable" in group && group.optionsReusable === true,
    image: imageOf(group, addressOf),
    wordList: "wordList" in group ? choices(group.wordList) : null,
    choose: chooseOf(group),
    table: group.type === "table_completion" ? group.table : null,
    steps: group.type === "flow_chart_completion" ? group.steps : null,
    questions: sheetQuestions(group),
  };
}

/** A Reading Test as the browser may see it while the Attempt runs. */
export function readingSheet(test: ReadingTest, addressOf: AddressOf = NO_ADDRESS): ReadingSheet {
  return {
    module: "reading",
    passages: test.reading.passages.map((passage) => ({
      title: passage.title,
      paragraphs: passage.paragraphs.map((item) => ({
        letter: item.letter ?? null,
        text: item.text,
      })),
      groups: passage.groups.map((group) => sheetGroup(group, passage.paragraphs, addressOf)),
    })),
  };
}

function sheetRecording(stretch: PartStretch, address: string | null): SheetRecording {
  const { from, to } = stretch;
  return stretch.recording.youtube === undefined
    ? { kind: "audio", url: address, from, to }
    : { kind: "youtube", videoId: stretch.recording.youtube, from, to };
}

/**
 * A Listening Test as the browser may see it while the Attempt runs: each part's stretch of the
 * one recording (decision 204), with the audio file's address as signed for this Attempt (null
 * where there is none), and the checking time its Test Kind gives.
 */
export function listeningSheet(
  test: ListeningTest,
  address: string | null,
  addressOf: AddressOf = NO_ADDRESS,
): ListeningSheet {
  const { parts } = test.listening;
  return {
    module: "listening",
    checkSeconds: LISTENING_CHECK_SECONDS,
    parts: partStretches(test.listening).map((stretch, index) => ({
      recording: sheetRecording(stretch, address),
      groups: (parts[index]?.groups ?? []).map((group) => sheetGroup(group, [], addressOf)),
    })),
  };
}

/**
 * A Writing Test as the browser may see it while the Attempt runs: each task with its picture's
 * address as signed for this Attempt (in the tasks' order; null where there is none).
 */
export function writingSheet(
  test: WritingTest,
  addresses: readonly (string | null)[],
): WritingSheet {
  const named = test.kind === "module";
  return {
    module: "writing",
    tasks: test.writing.tasks.map((task, index) => ({
      number: index + 1,
      name: named ? `Task ${String(task.task)}` : null,
      text: task.text,
      image: task.image === undefined ? null : (addresses[index] ?? null),
      minWords: task.minWords,
    })),
  };
}

/**
 * Any Test's sheet from its files' addresses by name (ticket 29, story 225: an Admin's preview
 * shows the very sheet a Student gets). Null for a Module not taken in this Release.
 */
export function sheetFor(test: TestFile, addressOf: AddressOf): TestSheet | null {
  if (test.module === "reading") return readingSheet(test, addressOf);
  if (test.module === "listening")
    return listeningSheet(test, addressOf(test.listening.recording.audio), addressOf);
  if (test.module === "writing")
    return writingSheet(
      test,
      test.writing.tasks.map((task) => addressOf(task.image)),
    );
  return null;
}
