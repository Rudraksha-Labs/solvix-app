import { listeningMinutes, listeningSeconds, recordingSource } from "./listening";
import type { QuestionGroup } from "./groups";
import type { Recording } from "./media";
import type { TestFile } from "./schema";
import type { MediaKind } from "./words";

/**
 * What a checked Test holds: its question groups, the files it names, its size in words. Read by
 * the publishing rules, the Question Bank list and the import report.
 */

export type NamedMedia = { readonly name: string; readonly kind: MediaKind };

/** Every question group of a Reading or Listening Test, in order. */
export function groupsOf(test: TestFile): readonly QuestionGroup[] {
  if (test.module === "reading") return test.reading.passages.flatMap((passage) => passage.groups);
  if (test.module === "listening") return test.listening.parts.flatMap((part) => part.groups);
  return [];
}

/** How many options each of a group's questions picks: 1, or 2 or 3 with `choose` (7.3). */
export function chooseOf(group: QuestionGroup): number {
  return group.type === "multiple_choice" ? (group.choose ?? 1) : 1;
}

/** The numbers one question takes: its own, and the next ones for "choose two" (7.3). */
export function numbersOf(
  group: QuestionGroup,
  question: { readonly number: number },
): readonly number[] {
  return Array.from({ length: chooseOf(group) }, (_, index) => question.number + index);
}

/** Every number a Student answers in a Reading or Listening Test, in order. */
export function answerNumbers(test: TestFile): readonly number[] {
  return groupsOf(test).flatMap((group) =>
    group.questions.flatMap((question) => numbersOf(group, question)),
  );
}

/** How many question numbers a group uses: a "choose two" question uses two (7.3). */
export function numbersUsed(group: QuestionGroup): number {
  return group.questions.length * chooseOf(group);
}

/** How many questions a Reading or Listening Test has, by their numbers. */
export function questionCount(test: TestFile): number {
  return groupsOf(test).reduce((total, group) => total + numbersUsed(group), 0);
}

function recordings(test: TestFile): readonly (Recording | undefined)[] {
  if (test.module === "listening") return [recordingSource(test.listening.recording)];
  if (test.module !== "speaking") return [];
  return test.speaking.parts.flatMap((part) =>
    part.part === 2 ? [part.recording] : part.questions.map((question) => question.recording),
  );
}

function images(test: TestFile): readonly (string | undefined)[] {
  if (test.module === "writing") return test.writing.tasks.map((task) => task.image);
  return groupsOf(test).map((group) =>
    group.type === "diagram_label_completion" || group.type === "map_labelling"
      ? group.image
      : undefined,
  );
}

/** Every picture and audio file the Test names, each once, in order. */
export function namedMedia(test: TestFile): readonly NamedMedia[] {
  const audio = recordings(test).flatMap((item) => (item?.audio === undefined ? [] : [item.audio]));
  const named: NamedMedia[] = [
    ...images(test).flatMap((name) =>
      name === undefined ? [] : [{ name, kind: "image" as const }],
    ),
    ...audio.map((name) => ({ name, kind: "audio" as const })),
  ];
  return named.filter(
    (item, index) => named.findIndex((other) => other.name === item.name) === index,
  );
}

/** The YouTube video ids the Test's recordings give. */
export function youtubeIds(test: TestFile): readonly string[] {
  return recordings(test).flatMap((item) => (item?.youtube === undefined ? [] : [item.youtube]));
}

/** How many passages, parts, tasks or Speaking parts the Test has. */
export function sectionCount(test: TestFile): number {
  if (test.module === "reading") return test.reading.passages.length;
  if (test.module === "listening") return test.listening.parts.length;
  if (test.module === "writing") return test.writing.tasks.length;
  return test.speaking.parts.length;
}

function speakingQuestions(test: TestFile): number {
  if (test.module !== "speaking") return 0;
  return test.speaking.parts.reduce(
    (total, part) => total + (part.part === 2 ? 1 : part.questions.length),
    0,
  );
}

const plural = (count: number, word: string): string =>
  `${String(count)} ${word}${count === 1 ? "" : "s"}`;

/** The Test's size in words, as the Question Bank list shows it. */
export function sizeWords(test: TestFile): string {
  if (test.module === "writing") return plural(test.writing.tasks.length, "task");
  if (test.module === "speaking") return plural(speakingQuestions(test), "speaking question");
  return plural(questionCount(test), "question");
}

/**
 * How long the Test lasts, in minutes: a Listening Test's from its parts' times and its checking
 * time (decision 204), every other Test's from its "minutes".
 */
export function testMinutes(test: TestFile): number {
  return test.module === "listening" ? listeningMinutes(test.listening) : test.minutes;
}

/** How long the Test lasts, in seconds: what an Attempt's deadline is worked out from. */
export function testSeconds(test: TestFile): number {
  return test.module === "listening" ? listeningSeconds(test.listening) : test.minutes * 60;
}
