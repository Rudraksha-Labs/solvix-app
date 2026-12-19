import { and, count, desc, eq, inArray, isNull, sql, sum, type SQL } from "drizzle-orm";
import { z } from "zod";

import type { Executor } from "@/lib/db";
import { workCount, type Work } from "@/lib/test-form";
import {
  MODULES,
  publishProblems,
  sizeWords,
  TEST_KINDS,
  testFileSchema,
  type MediaKind,
  type TestFile,
  type TestKind,
  type TestModule,
} from "@/lib/test-format";

import {
  recordingProblems,
  recordingsOf,
  recordingSummary,
  type PartRecording,
  type RecordingState,
} from "./recordings";
import { recordingChecks, testMedia, tests, testVersions } from "./tables";
import { unfinishedProblems, worksOf } from "./work-rows";

/**
 * Reading the Question Bank for Admins (stories 209, 210 and 213): the list with its filters,
 * and one Test with why it cannot be published yet and which of its files are missing.
 */

export const TEST_STATES = ["draft", "published", "hidden"] as const;
export type TestState = (typeof TEST_STATES)[number];

/** The list's filters and page, as the page's address holds them (story 210). */
export const bankFilterSchema = z.strictObject({
  module: z.enum(MODULES).optional(),
  kind: z.enum(TEST_KINDS).optional(),
  state: z.enum(TEST_STATES).optional(),
  page: z
    .string()
    .regex(/^[1-9]\d{0,4}$/)
    .transform(Number)
    .or(z.number().int().min(1).max(99_999))
    .optional(),
});
export type BankFilter = z.infer<typeof bankFilterSchema>;

export type BankRow = {
  readonly id: string;
  readonly title: string;
  readonly module: TestModule;
  readonly kind: TestKind;
  readonly state: TestState;
  readonly size: string;
  /**
   * Why its newest version cannot be published yet; empty when it can. For a published Test,
   * what is missing from a change, while Students keep the last complete version.
   */
  readonly problems: readonly string[];
  /** How many Attempts were started on it, across its versions (story 209). */
  readonly timesTaken: number;
  /** For a Listening Test, whether its recordings play (stories 209 and 233); null otherwise. */
  readonly recording: RecordingState | null;
};

const rowSchema = z.strictObject({
  id: z.uuid(),
  title: z.string(),
  module: z.enum(MODULES),
  kind: z.enum(TEST_KINDS),
  state: z.enum(TEST_STATES),
});

type Latest = {
  readonly versionId: string;
  readonly number: number;
  readonly test: TestFile;
  readonly timesTaken: number;
};

/** The newest version of each Test, its content checked again against the format. */
async function latestVersions(
  db: Executor,
  testIds: readonly string[],
): Promise<Map<string, Latest>> {
  if (testIds.length === 0) return new Map();
  const rows = await db
    .select()
    .from(testVersions)
    .where(inArray(testVersions.testId, [...testIds]))
    .orderBy(testVersions.testId, desc(testVersions.number));
  const latest = new Map<string, Latest>();
  rows.forEach((row) => {
    if (!latest.has(row.testId))
      latest.set(row.testId, {
        versionId: row.id,
        number: row.number,
        test: testFileSchema.parse(row.content),
        timesTaken: row.timesTaken,
      });
  });
  return latest;
}

/**
 * The names of the files each version already has. An audio file the daily check found gone
 * from the store is not had: it is missing, and can be added again (ticket 26).
 */
async function mediaNames(
  db: Executor,
  versionIds: readonly string[],
): Promise<Map<string, Set<string>>> {
  const names = new Map<string, Set<string>>();
  if (versionIds.length === 0) return names;
  const gone = and(
    eq(recordingChecks.source, "audio"),
    eq(recordingChecks.ref, sql`${testMedia.fileId}::text`),
    eq(recordingChecks.state, "broken"),
  );
  const rows = await db
    .select({ versionId: testMedia.versionId, name: testMedia.name })
    .from(testMedia)
    .leftJoin(recordingChecks, gone)
    .where(and(inArray(testMedia.versionId, [...versionIds]), isNull(recordingChecks.ref)));
  rows.forEach((row) =>
    names.set(row.versionId, (names.get(row.versionId) ?? new Set()).add(row.name)),
  );
  return names;
}

/** How many Attempts were started on each Test, across its versions (story 209). */
async function timesTakenOf(
  db: Executor,
  testIds: readonly string[],
): Promise<ReadonlyMap<string, number>> {
  if (testIds.length === 0) return new Map();
  const rows = await db
    .select({ testId: testVersions.testId, taken: sum(testVersions.timesTaken).mapWith(Number) })
    .from(testVersions)
    .where(inArray(testVersions.testId, [...testIds]))
    .groupBy(testVersions.testId);
  return new Map(rows.map((row) => [row.testId, row.taken]));
}

export function whereOf(filter: BankFilter): SQL | undefined {
  return and(
    filter.module === undefined ? undefined : eq(tests.module, filter.module),
    filter.kind === undefined ? undefined : eq(tests.kind, filter.kind),
    filter.state === undefined ? undefined : eq(tests.state, filter.state),
  );
}

type Shown = Pick<BankRow, "size" | "problems" | "recording"> & {
  readonly present: ReadonlySet<string>;
  readonly parts: readonly PartRecording[];
};

/** What the list and a Test's page show of each version: its size, problems and recordings. */
async function shownOf(db: Executor, versions: readonly Latest[]): Promise<Map<string, Shown>> {
  const names = await mediaNames(
    db,
    versions.map((item) => item.versionId),
  );
  const recordings = await recordingsOf(db, versions);
  return new Map(
    versions.map((version) => {
      const present = names.get(version.versionId) ?? new Set<string>();
      const parts = recordings.get(version.versionId) ?? [];
      const problems = [
        ...publishProblems(version.test, present),
        ...recordingProblems(parts, "publish"),
      ];
      const size = sizeWords(version.test);
      return [
        version.versionId,
        { size, problems, recording: recordingSummary(parts), present, parts },
      ];
    }),
  );
}

const rowOf = (row: typeof tests.$inferSelect): z.infer<typeof rowSchema> =>
  rowSchema.parse({
    id: row.id,
    title: row.title,
    module: row.module,
    kind: row.kind,
    state: row.state,
  });

type Row = z.infer<typeof rowSchema>;

/**
 * One row of the list. A Test whose form work is unfinished (ticket 29) shows the work's
 * problems; one with no version yet shows the work's size.
 */
function bankRow(row: Row, found: Shown | undefined, work: Work | undefined, timesTaken: number) {
  const unfinished = work === undefined ? null : unfinishedProblems(work);
  if (found !== undefined) {
    const { size, problems, recording } = found;
    return [{ ...row, size, problems: unfinished ?? problems, recording, timesTaken }];
  }
  if (work === undefined) return [];
  const recording: RecordingState | null = row.module === "listening" ? "missing" : null;
  return [
    { ...row, size: workCount(work).words, problems: unfinished ?? [], recording, timesTaken },
  ];
}

/** The Question Bank's Tests, newest first, filtered by Module, Test Kind and state. */
export async function listTests(db: Executor, filter: BankFilter): Promise<readonly BankRow[]> {
  return rowsOf(
    db,
    await db.select().from(tests).where(whereOf(filter)).orderBy(desc(tests.createdAt), tests.id),
  );
}

/** Rows of the list for these Tests, their newest versions read for just them. */
export async function rowsOf(
  db: Executor,
  selected: readonly (typeof tests.$inferSelect)[],
): Promise<readonly BankRow[]> {
  const rows = selected.map(rowOf);
  const read = await readsFor(
    db,
    rows.map((row) => row.id),
  );
  return rows.flatMap((row) =>
    bankRow(
      row,
      read.shown.get(read.latest.get(row.id)?.versionId ?? ""),
      read.works.get(row.id),
      read.taken.get(row.id) ?? 0,
    ),
  );
}

/** What the list needs beside each Test: newest version, what it shows, its works and times taken. */
async function readsFor(db: Executor, ids: readonly string[]) {
  const [latest, taken, works] = await Promise.all([
    latestVersions(db, ids),
    timesTakenOf(db, ids),
    worksOf(db, ids),
  ]);
  return { latest, taken, works, shown: await shownOf(db, [...latest.values()]) };
}

/** How many Tests there are in all, and how many are published. */
export async function bankCounts(
  db: Executor,
): Promise<{ readonly all: number; readonly published: number }> {
  const rows = await db
    .select({ state: tests.state, found: count() })
    .from(tests)
    .groupBy(tests.state);
  const all = rows.reduce((total, row) => total + row.found, 0);
  return { all, published: rows.find((row) => row.state === "published")?.found ?? 0 };
}

export type TestFileState = {
  readonly name: string;
  readonly kind: MediaKind;
  readonly present: boolean;
};

export { latestVersions, mediaNames, rowOf, shownOf, timesTakenOf };
export type { Shown };
export type { Latest };
