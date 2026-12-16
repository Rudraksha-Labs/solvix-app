import { eq } from "drizzle-orm";
import { z } from "zod";

import type { Database, Executor } from "@/lib/db";
import {
  blankListening,
  blankWork,
  checkWork,
  fromTestFile,
  type FormKind,
  type FormModule,
  type Work,
} from "@/lib/test-form";
import type { TestKind, TestModule } from "@/lib/test-format";

import { lockedTest, record, type ChangeInput } from "./changes";
import { latestVersions, mediaNames, timesTakenOf, type TestState } from "./reads";
import { checksOf, partRecordings, recordingProblems } from "./recordings";
import { tests, testWork } from "./tables";
import { repeatProblems } from "./repeats";
import { keepVersion } from "./work-version";
import { keptWork, kindIsOpen, workFiles } from "./work-rows";

/**
 * A Test built by hand (ticket 29; stories 215 to 225): started from its Module and Test Kind,
 * its work kept as a Draft at every save even while unfinished (story 223), and the content of
 * its newest version written whenever the work is a whole value of the Standard Test Format
 * (ADR 0009), following the version rule of ticket 18. What still stops publishing is said in
 * the form's words, with the recordings' checks.
 */

const STATES: readonly TestState[] = ["draft", "published", "hidden"];

export type NewTestInput = {
  readonly adminId: string;
  readonly module: FormModule;
  readonly kind: FormKind;
  readonly at: Date;
};

/**
 * Starts a Test of this Module and Test Kind as a Draft with an empty form (story 215). A
 * Listening Test starts with its Test Kind open, chosen at the end (decision 204).
 */
export async function createTest(db: Database, input: NewTestInput): Promise<string> {
  const work =
    input.module === "listening" ? blankListening() : blankWork(input.module, input.kind);
  return db.transaction(async (tx) => {
    const [made] = await tx
      .insert(tests)
      .values({
        ...{ module: input.module, kind: work.kind, title: "", state: "draft" },
        ...{ createdBy: input.adminId, createdAt: input.at, updatedAt: input.at },
      })
      .returning({ id: tests.id });
    if (made === undefined) throw new Error("The Test was not made.");
    await tx
      .insert(testWork)
      .values({ testId: made.id, content: work, savedBy: input.adminId, savedAt: input.at });
    await record(
      tx,
      { adminId: input.adminId, testId: made.id, at: input.at },
      "made the Test by hand",
    );
    return made.id;
  });
}

/** What the last check of a YouTube video found. */
export type VideoState = {
  readonly state: "plays" | "broken";
  readonly seconds: number | null;
  readonly listed: string | null;
  readonly problem: string | null;
};

const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;

function videoIdsIn(work: Work): readonly string[] {
  if (work.module !== "listening") return [];
  const { recording } = work;
  return recording.source === "youtube" && YOUTUBE_ID.test(recording.youtube)
    ? [recording.youtube]
    : [];
}

/** The last check of each YouTube video the work names. */
export async function videoStates(
  db: Executor,
  work: Work,
): Promise<Readonly<Record<string, VideoState>>> {
  const keys = videoIdsIn(work).map((ref) => ({ source: "youtube" as const, ref }));
  const checks = await checksOf(db, keys);
  return Object.fromEntries(
    [...checks.values()].map((row) => [
      row.ref,
      {
        state: row.state === "broken" ? "broken" : "plays",
        seconds: row.seconds,
        listed: row.listed,
        problem: row.problem,
      },
    ]),
  );
}

/** The names of the files the Test has: its newest version's and those uploaded from the form. */
export async function presentFiles(db: Executor, testId: string): Promise<ReadonlySet<string>> {
  const latest = (await latestVersions(db, [testId])).get(testId);
  const kept =
    latest === undefined
      ? undefined
      : (await mediaNames(db, [latest.versionId])).get(latest.versionId);
  const uploaded = (await workFiles(db, testId)).map((file) => file.name);
  return new Set([...(kept ?? []), ...uploaded]);
}

/**
 * Why the work cannot be published: the format's problems, then publishing's, the recordings',
 * and a recording another Test already uses (decision 204).
 */
export async function workProblems(
  db: Executor,
  work: Work,
  facts: { readonly testId: string; readonly present: ReadonlySet<string> },
): Promise<readonly string[]> {
  const checked = checkWork(work, facts.present);
  if (!checked.complete) return checked.problems;
  const keys = videoIdsIn(work).map((ref) => ({ source: "youtube" as const, ref }));
  const parts = partRecordings(checked.test, new Map(), await checksOf(db, keys));
  const repeats = await repeatProblems(db, [checked.test], { testId: facts.testId });
  return [...checked.problems, ...recordingProblems(parts, "publish"), ...repeats];
}

/** What the form shows of a Test besides its work: the files it has and what is missing. */
export type WorkFacts = {
  readonly present: readonly string[];
  readonly videos: Readonly<Record<string, VideoState>>;
  readonly problems: readonly string[];
};

export async function workFacts(db: Executor, testId: string, work: Work): Promise<WorkFacts> {
  const present = await presentFiles(db, testId);
  return {
    present: [...present].sort(),
    videos: await videoStates(db, work),
    problems: await workProblems(db, work, { testId, present }),
  };
}

export type TestWork = WorkFacts & {
  readonly id: string;
  readonly module: TestModule;
  readonly kind: TestKind;
  readonly state: TestState;
  readonly timesTaken: number;
  /** The newest version's number; null while the Test has none yet. */
  readonly version: number | null;
  /** The work to edit; null when the form cannot hold this Test unchanged (Release 3, Speaking). */
  readonly work: Work | null;
};

async function workToEdit(
  db: Executor,
  testId: string,
): Promise<{ work: Work | null; version: number | null }> {
  const latest = (await latestVersions(db, [testId])).get(testId);
  const kept = await keptWork(db, testId);
  const work = kept ?? (latest === undefined ? null : fromTestFile(latest.test));
  return { work, version: latest?.number ?? null };
}

/** One Test as the form opens it; null for an unknown or malformed id. */
export async function testWorkFor(db: Executor, testId: string): Promise<TestWork | null> {
  if (!z.uuid().safeParse(testId).success) return null;
  const [row] = await db.select().from(tests).where(eq(tests.id, testId));
  if (row === undefined) return null;
  const { work, version } = await workToEdit(db, testId);
  const facts =
    work === null ? { present: [], videos: {}, problems: [] } : await workFacts(db, testId, work);
  const state = STATES.find((item) => item === row.state) ?? "draft";
  return {
    ...{
      id: row.id,
      module: z.enum(["reading", "listening", "writing", "speaking"]).parse(row.module),
    },
    ...{ kind: z.enum(["express", "module"]).parse(row.kind), state, version, work, ...facts },
    timesTaken: (await timesTakenOf(db, [testId])).get(testId) ?? 0,
  };
}

export type SaveWorkResult =
  | ({ readonly ok: true; readonly version: number | null } & WorkFacts)
  | { readonly ok: false; readonly reason: "not_found" | "locked" }
  | { readonly ok: false; readonly reason: "repeats"; readonly problems: readonly string[] };

/**
 * Why whole work with its Test Kind chosen would repeat another Test's recording (spec "No
 * repeats": refused on saving). While the Test Kind is open the choice at the end checks it.
 */
async function repeatsOf(tx: Executor, testId: string, work: Work): Promise<readonly string[]> {
  if (work.module !== "listening" || kindIsOpen(work)) return [];
  const checked = checkWork(work, await presentFiles(tx, testId));
  return checked.complete ? repeatProblems(tx, [checked.test], { testId }) : [];
}

/**
 * Saves the form's work (story 223), kept even while unfinished; the Module and Test Kind cannot
 * change, and work repeating another Test's recording is refused. When it is a whole value of the
 * format it becomes the newest version's content.
 */
export async function saveTestWork(
  db: Database,
  input: ChangeInput & { readonly work: Work },
): Promise<SaveWorkResult> {
  const saved = await db.transaction(async (tx) => {
    const test = await lockedTest(tx, input.testId);
    if (test === null) return { ok: false, reason: "not_found" } as const;
    if (test.module !== input.work.module || test.kind !== input.work.kind)
      return { ok: false, reason: "locked" } as const;
    if (kindIsOpen(await keptWork(tx, test.id)) !== kindIsOpen(input.work))
      return { ok: false, reason: "locked" } as const;
    const repeats = await repeatsOf(tx, test.id, input.work);
    if (repeats.length > 0) return { ok: false, reason: "repeats", problems: repeats } as const;
    await keepWork(tx, input);
    return { ok: true, version: await keepVersion(tx, test, input) } as const;
  });
  if (!saved.ok) return saved;
  return { ...saved, ...(await workFacts(db, input.testId, input.work)) };
}

/** Keeps the form's work as typed, and the Test's title from it. */
export async function keepWork(
  tx: Executor,
  input: ChangeInput & { readonly work: Work },
): Promise<void> {
  const values = { content: input.work, savedBy: input.adminId, savedAt: input.at };
  await tx
    .insert(testWork)
    .values({ testId: input.testId, ...values })
    .onConflictDoUpdate({ target: testWork.testId, set: values });
  await tx
    .update(tests)
    .set({ title: input.work.title.slice(0, 200), updatedAt: input.at })
    .where(eq(tests.id, input.testId));
}
