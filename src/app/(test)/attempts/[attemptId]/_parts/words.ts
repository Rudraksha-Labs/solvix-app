import { WRITING_MAX } from "@/lib/forms/attempts";
import { QUESTION_TYPE_NAMES, type QuestionType } from "@/lib/test-format";
import type { SheetGroup, TestSheet } from "@/modules/attempts";

/**
 * The words of the running test (ticket 19; prototype: the test frame). Pure, so they are tested
 * on their own. Sentence case; glossary words keep their capitals.
 */

const plural = (count: number, one: string, many: string): string =>
  `${String(count)} ${count === 1 ? one : many}`;

/** A group's heading: "Questions 1 to 5: Multiple Choice". */
export function groupHeading(numbers: readonly number[], type: QuestionType): string {
  const first = numbers[0] ?? 0;
  const last = numbers[numbers.length - 1] ?? first;
  const range =
    first === last ? `Question ${String(first)}` : `Questions ${String(first)} to ${String(last)}`;
  return `${range}: ${QUESTION_TYPE_NAMES[type]}`;
}

/**
 * Every question group on the sheet, in order: a Reading Test's passages or a Listening Test's
 * parts. A Writing Test has tasks, not questions.
 */
export function sheetGroups(sheet: TestSheet): readonly SheetGroup[] {
  if (sheet.module === "reading") return sheet.passages.flatMap((passage) => passage.groups);
  if (sheet.module === "listening") return sheet.parts.flatMap((part) => part.groups);
  return [];
}

/** Every question number on the sheet, in order. */
export function sheetNumbers(sheet: TestSheet): readonly number[] {
  return sheetGroups(sheet).flatMap((group) =>
    group.questions.flatMap((question) => question.numbers),
  );
}

/** The questions not answered yet, in order. */
export function unanswered(
  numbers: readonly number[],
  answers: Readonly<Record<number, string>>,
): readonly number[] {
  return numbers.filter((number) => (answers[number] ?? "").trim() === "");
}

/** The first line of the Submit confirmation (story 79). */
export function unansweredWords(missing: readonly number[], total: number): string {
  if (missing.length === 0) return `All ${plural(total, "question is", "questions are")} answered.`;
  const verb = missing.length === 1 ? "is" : "are";
  return `${String(missing.length)} of ${plural(total, "question", "questions")} ${verb} unanswered: ${missing.join(", ")}.`;
}

/** The foot's count: "3 of 40 answered". */
export function answeredWords(answered: number, total: number): string {
  return `${String(answered)} of ${String(total)} answered`;
}

export const LEAVE = {
  title: "Leave the test?",
  timer: "The timer keeps running while you are away, and it cannot be paused.",
  saved: "Your answers so far are saved. You can come back from Home.",
  stay: "Stay here",
  leave: "Leave test",
} as const;

export const SUBMIT = {
  title: "Submit your answers?",
  final: "You cannot change your answers after this.",
  keep: "Keep working",
  submit: "Submit",
  failed: "Your answers were not submitted. Check your connection and try again.",
  timeUp: "The time is up. Submitting your answers…",
} as const;

/** The Reading screen's panes and passages (ticket 20; prototype: Reading test). */
export const PANES = {
  show: "Show",
  passage: "Passage",
  questions: "Questions",
  passages: "Passages",
} as const;

/** "Passage 2". */
export function passageName(index: number): string {
  return `Passage ${String(index + 1)}`;
}

/** The highlighter's words (story 88; prototype: Reading test). */
export const HIGHLIGHT = {
  tool: "Highlight",
  off: "Turn on Highlight, then select words to mark them.",
  on: "Highlight is on: select words in the passage to mark them. Press a mark to remove it.",
} as const;

/** The Submit confirmation's line about flags: "Still flagged: 3, 7." */
export function flaggedWords(flagged: readonly number[]): string {
  return flagged.length === 0 ? "" : `Still flagged: ${flagged.join(", ")}.`;
}

const LIMIT_NUMBERS = ["one", "two", "three", "four", "five"] as const;

/** A gap group's word limit, shown when its instruction does not say it (ticket 21). */
export function limitWords(limit: number): string {
  const count = LIMIT_NUMBERS[limit - 1] ?? String(limit);
  const words = `${count} word${limit === 1 ? "" : "s"} at most for each answer.`;
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** Whether an instruction already says the word limit: "NO MORE THAN TWO WORDS", "ONE WORD". */
export function statesLimit(instruction: string, limit: number): boolean {
  return [...instruction.toLowerCase().matchAll(/\b(one|two|three|four|five|\d+)\s+words?\b/g)]
    .map((found) => found[1] ?? "")
    .some((count) => count === String(limit) || count === LIMIT_NUMBERS[limit - 1]);
}

/** The Listening screen's words (ticket 25; stories 97 to 108; prototype: Listening test). */
export const LISTENING = {
  player: "The recording",
  checkTitle: "Step 1 of 2: sound check",
  checkText:
    "Put on your headphones and play the test sound. Set the volume on your device now: the recording plays once only.",
  playSample: "Play the test sound",
  sampled: "The test sound is playing. Press “I can hear it” when you hear it.",
  heard: "I can hear it",
  readyTitle: "Step 2 of 2: start when you are ready",
  readyStarts: "The test starts when you press “Start the recording”. The recording plays once.",
  readyNoPause:
    "You cannot pause it, rewind it or skip ahead. It keeps playing if you leave the page.",
  readyOnePart: "After the recording you get 30 seconds to check your answers.",
  readyEnds: "The test ends by itself when the time is over. You can submit before that.",
  start: "Start the recording",
  loading: "Getting the recording ready…",
  resumeTitle: "The recording kept playing while you were away",
  resumeText:
    "It carries on from where it is now. The part you missed is not played again, and the timer kept running.",
  carryOn: "Carry on with the recording",
  heldText:
    "Your browser did not start the sound by itself. The part plays from its beginning when you press, so you miss nothing.",
  checkTimer: "Check",
  checkTimerName: "Checking time left",
  playing: "The recording is playing",
  progress: "How far through the recording",
  endedTitle: "The recording has finished",
  checkNow: "You have 30 seconds to check your answers.",
  lastCheck: "Half a minute is left to check your answers.",
  brokenTitle: "This recording cannot be played",
  brokenText:
    "Your test was stopped before it began, so it was not counted: your Monthly Allowance is as it was.",
  lostTitle: "Connection error",
  lostWhy: "The recording stopped for too long, so the test cannot go on.",
  lostText:
    "This test was not counted: your Monthly Allowance is as it was. Check your connection, then start the test again.",
  cancelling: "Stopping the test…",
  cancelFailed: "The test could not be stopped. Check your connection and try again.",
  tryAgain: "Try again",
  backToTests: "Back to Tests",
} as const;

/** "Part 2". */
export function partName(index: number): string {
  return `Part ${String(index + 1)}`;
}

/** A part waits at its start for a press (decision 246): "Press to hear Part 2". */
export function heldWords(part: number): string {
  return `Press to hear ${partName(part)}`;
}

/** The top timer's name while a part plays (decision 247): "Time left in Part 2". */
export function partTimerName(part: number): string {
  return `Time left in ${partName(part)}`;
}

/** A place in a recording: "4:05". */
export function minutesAndSeconds(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(whole / 60))}:${String(whole % 60).padStart(2, "0")}`;
}

/** How far through: "0:42 of 5:48", or "0:42" before the length is known. */
export function placeWords(seconds: number, duration: number | null): string {
  const here = minutesAndSeconds(seconds);
  return duration === null ? here : `${here} of ${minutesAndSeconds(duration)}`;
}

/** The playing title, short for the slim bar (decision 218): "Playing · Part 2 of 4". */
export function playingWords(part: number, parts: number): string {
  if (parts < 2) return LISTENING.playing;
  return `Playing · ${partName(part)} of ${String(parts)}`;
}

/** The last checking time's line (story 104; decision 215). */
export function checkingWords(left: string): string {
  return `The test submits itself in ${left}.`;
}

/** What the start step says before the recording starts, by how many parts (decision 215). */
export function readyLines(parts: number): readonly string[] {
  const middle =
    parts < 2
      ? [LISTENING.readyOnePart]
      : [
          `There are ${String(parts)} parts. A part's questions show when that part starts.`,
          "After each part you get 30 seconds to check your answers. You can go back to an earlier part, but not on to a later one.",
        ];
  return [LISTENING.readyStarts, LISTENING.readyNoPause, ...middle, LISTENING.readyEnds];
}

/** A part's checking time: "Part 1 has finished". */
export function partEndedWords(part: number): string {
  return `${partName(part)} has finished`;
}

/** "Part 2 starts in 24 seconds." */
export function nextPartWords(part: number, left: number): string {
  return `${partName(part)} starts in ${String(left)} second${left === 1 ? "" : "s"}.`;
}

/** What a screen reader hears when a later part starts. */
export function partStartedWords(part: number): string {
  return `${partName(part)} has started. Its questions are on the screen.`;
}

/** The Writing screen's words (ticket 27; stories 109 to 117; prototype: Writing test). */
export const WRITING = {
  tasks: "Tasks",
  yourTask: "Your task",
  showTask: "Show task",
  hideTask: "Hide task",
  enlarge: "Enlarge the picture",
  close: "Close",
  picture: (task: string): string => `The picture for ${task}`,
  pictureTitle: (task: string): string => `${task}: the picture`,
  answer: (task: string | null): string =>
    task === null ? "Your answer" : `Your answer to ${task}`,
  minimum: (words: number): string => `Write at least ${String(words)} words.`,
} as const;

/**
 * When a Writing answer is saved (story 116): a moment after typing stops, and at least every few
 * seconds while it goes on; up to the longest text kept.
 */
export const WRITING_TIMING = { pauseMs: 1500, mostWaitMs: 5000, longest: WRITING_MAX } as const;

/** "1 word", "250 words". */
export function wordsWord(words: number): string {
  return plural(words, "word", "words");
}

/** A task's tab: "Task 1 · 120 words". */
export function taskTabWords(task: string, words: number): string {
  return `${task} · ${wordsWord(words)}`;
}

/** A task's line in the Submit confirmation: "Task 2: 120 words, under the minimum of 250". */
export function taskSubmitWords(task: string | null, words: number, minimum: number): string {
  const head = `${task ?? WRITING.yourTask}: ${wordsWord(words)}`;
  return words >= minimum ? head : `${head}, under the minimum of ${String(minimum)}`;
}
