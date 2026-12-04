import type { Executor } from "@/lib/db";
import type { ListeningTest, ReadingTest } from "@/lib/test-format";
import { readAddress, type FileStorage } from "@/modules/files";
import { versionFile } from "@/modules/question-bank";

import { recordingState, type RecordingState } from "./listening";
import { answersOf, ownAttempt, pastGrace, type AttemptRow } from "./rows";
import { takeable, versionOf } from "./running";
import { listeningSheet, readingSheet, type TestSheet } from "./sheet";
import { closeAttempt } from "./submit";

/**
 * Opening an Attempt (story 76): on any device, the same Attempt with its answers and the time
 * really left, as the server's deadline and the server's time (ADR 0004). The Test comes as its
 * sheet, never with its answers (story 85). Opened after its time ran out, it is submitted.
 * A Listening Attempt (ticket 25) also carries where its recording is, and each audio part by a
 * short-lived address signed for the Student whose Attempt it is (ADR 0005).
 */

export type RunningAttempt = {
  readonly state: "running";
  readonly attemptId: string;
  readonly title: string;
  readonly module: (ReadingTest | ListeningTest)["module"];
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

/** Each audio part's short-lived address, in the parts' order (null for a video part). */
async function addresses(
  db: Executor,
  signing: { readonly storage: FileStorage; readonly at: Date },
  versionId: string,
  test: ListeningTest,
): Promise<readonly (string | null)[]> {
  const { storage, at } = signing;
  return Promise.all(
    test.listening.parts.map(async (part) => {
      const name = part.recording.audio;
      const fileId = name === undefined ? null : await versionFile(db, versionId, name);
      if (fileId === null) return null;
      const address = await readAddress(db, storage, { fileId, at, mayRead: () => true });
      return address?.url ?? null;
    }),
  );
}

async function sheetOf(
  db: Executor,
  row: AttemptRow,
  test: ReadingTest | ListeningTest,
  signing: { readonly storage: FileStorage | undefined; readonly at: Date },
): Promise<TestSheet> {
  if (test.module === "reading") return readingSheet(test);
  const { storage, at } = signing;
  if (storage === undefined) throw new Error("A Listening Attempt needs the file store.");
  return listeningSheet(test, await addresses(db, { storage, at }, row.versionId, test));
}

/**
 * The Attempt for its own Student; null for anyone else's or an unknown id. A Listening Attempt
 * needs the file store, to sign its recordings' addresses.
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
