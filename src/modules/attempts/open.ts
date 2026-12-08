import type { Executor } from "@/lib/db";
import { groupsOf, type ReadingTest } from "@/lib/test-format";
import type { FileStorage } from "@/modules/files";

import { recordingState, type RecordingState } from "./listening";
import { answersOf, ownAttempt, pastGrace, type AttemptRow } from "./rows";
import { takeable, versionOf, type TakeableTest } from "./running";
import { sheetFor, type TestSheet } from "./sheet";
import { addresses } from "./sign";
import { closeAttempt } from "./submit";

/**
 * Opening an Attempt (story 76): on any device, the same Attempt with its answers and the time
 * really left, as the server's deadline and the server's time (ADR 0004). The Test comes as its
 * sheet, never with its answers (story 85). Opened after its time ran out, it is submitted.
 * A Listening Attempt (ticket 25) also carries where its recording is, and each audio part by a
 * short-lived address signed for the Student whose Attempt it is (ADR 0005). A Writing Attempt
 * (ticket 27) carries each task's picture the same way, and never its Model Answer; so does a
 * diagram of Reading or Listening (ticket 09).
 */

export type RunningAttempt = {
  readonly state: "running";
  readonly attemptId: string;
  /** The Test, so a report from the test screen can name it (ticket 41). */
  readonly testId: string;
  readonly title: string;
  readonly module: TakeableTest["module"];
  readonly kind: ReadingTest["kind"];
  /** The timer's length in minutes, for its five-minute warning. */
  readonly minutes: number;
  readonly deadline: Date;
  readonly now: Date;
  readonly sheet: TestSheet;
  readonly answers: Readonly<Record<number, string>>;
  /** Where a Listening recording is; null for Reading. */
  readonly recording: RecordingState | null;
};

export type OpenAttempt =
  { readonly state: "submitted"; readonly attemptId: string } | RunningAttempt;

export type OpenInput = {
  readonly studentId: string;
  readonly attemptId: string;
  readonly at: Date;
};

/** The files a Test's sheet names: audio, a Writing task's picture, a group's diagram. */
function namedFiles(test: TakeableTest): readonly string[] {
  const diagrams = test.module === "writing" ? [] : groupsOf(test);
  const names = [
    ...(test.module === "listening"
      ? test.listening.parts.map((part) => part.recording.audio)
      : []),
    ...(test.module === "writing" ? test.writing.tasks.map((task) => task.image) : []),
    ...diagrams.map((group) => ("image" in group ? group.image : undefined)),
  ];
  return names.filter((name) => name !== undefined);
}

async function sheetOf(
  db: Executor,
  row: AttemptRow,
  test: TakeableTest,
  signing: { readonly storage: FileStorage | undefined; readonly at: Date },
): Promise<TestSheet> {
  const names = namedFiles(test);
  const { storage, at } = signing;
  if (names.length > 0 && storage === undefined)
    throw new Error("This Attempt needs the file store.");
  const signed =
    storage === undefined ? [] : await addresses(db, { storage, at }, row.versionId, names);
  const byName = new Map(names.map((name, index) => [name, signed[index] ?? null]));
  return sheetOrFail(test, byName);
}

function sheetOrFail(test: TakeableTest, byName: ReadonlyMap<string, string | null>): TestSheet {
  const sheet = sheetFor(test, (name) => (name === undefined ? null : (byName.get(name) ?? null)));
  if (sheet === null) throw new Error("This Module's test screen is not built yet.");
  return sheet;
}

/**
 * The Attempt for its own Student; null for anyone else's or an unknown id. A Listening or
 * Writing Attempt needs the file store, to sign its recordings' or pictures' addresses.
 */
export async function openAttempt(
  db: Executor,
  input: OpenInput,
  storage?: FileStorage,
): Promise<OpenAttempt | null> {
  const row = await ownAttempt(db, input.studentId, input.attemptId);
  if (row === null) return null;
  const submitted = { state: "submitted", attemptId: row.id } as const;
  if (row.submittedAt !== null) return submitted;
  if (pastGrace(row, input.at)) {
    await closeAttempt(db, row, input.at);
    return submitted;
  }
  const test = await versionOf(db, row);
  if (!takeable(test)) throw new Error("This Module's test screen is not built yet.");
  return {
    state: "running",
    attemptId: row.id,
    testId: row.testId,
    title: test.title,
    module: test.module,
    kind: test.kind,
    minutes: row.seconds / 60,
    deadline: row.deadline,
    now: input.at,
    sheet: await sheetOf(db, row, test, { storage, at: input.at }),
    answers: await answersOf(db, row.id),
    recording: test.module === "listening" ? recordingState(row) : null,
  };
}
