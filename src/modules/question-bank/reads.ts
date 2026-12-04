import { and, count, desc, eq, inArray, isNull, sql, sum, type SQL } from "drizzle-orm";
import { z } from "zod";

import type { Executor } from "@/lib/db";
import {
  groupsOf,
  laterReleaseParts,
  MODULES,
  namedMedia,
  publishProblems,
  QUESTION_TYPE_NAMES,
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
import { recordingChecks, testImports, testMedia, tests, testVersions } from "./tables";

/**
 * Reading the Question Bank for Admins (stories 209, 210 and 213): the list with its filters,
 * and one Test with why it cannot be published yet and which of its files are missing.
 */

export const TEST_STATES = ["draft", "published", "hidden"] as const;
export type TestState = (typeof TEST_STATES)[number];

/** The list's filters, as the page's address holds them (story 210). */
export const bankFilterSchema = z.strictObject({
  module: z.enum(MODULES).optional(),
  kind: z.enum(TEST_KINDS).optional(),
  state: z.enum(TEST_STATES).optional(),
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

function whereOf(filter: BankFilter): SQL | undefined {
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

/** The Question Bank's Tests, newest first, filtered by Module, Test Kind and state. */
export async function listTests(db: Executor, filter: BankFilter): Promise<readonly BankRow[]> {
  const rows = (
    await db.select().from(tests).where(whereOf(filter)).orderBy(desc(tests.createdAt))
  ).map(rowOf);
  const ids = rows.map((row) => row.id);
  const [latest, taken] = await Promise.all([latestVersions(db, ids), timesTakenOf(db, ids)]);
  const shown = await shownOf(db, [...latest.values()]);
  return rows.flatMap((row) => {
    const found = shown.get(latest.get(row.id)?.versionId ?? "");
    if (found === undefined) return [];
    const { size, problems, recording } = found;
    return [{ ...row, size, problems, recording, timesTaken: taken.get(row.id) ?? 0 }];
  });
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

export type AdminTest = BankRow & {
  readonly minutes: number;
  readonly version: number;
  readonly questionTypes: readonly string[];
  readonly files: readonly TestFileState[];
  /** What this Test uses that a later Release shows (README section 12). */
  readonly laterRelease: readonly string[];
  readonly createdAt: Date;
  /** The newest version's content, with its accepted answers: for Admins only, never a Student. */
  readonly content: TestFile;
  /** Each Listening part's recording and whether it plays (ticket 26). */
  readonly recordings: readonly PartRecording[];
};

function adminTestOf(
  found: typeof tests.$inferSelect,
  version: Latest,
  shown: Shown,
  timesTaken: number,
): AdminTest {
  const { present, parts, ...facts } = shown;
  const types = groupsOf(version.test).map((group) => QUESTION_TYPE_NAMES[group.type]);
  return {
    ...rowOf(found),
    ...facts,
    timesTaken,
    recordings: parts,
    content: version.test,
    minutes: version.test.minutes,
    version: version.number,
    questionTypes: [...new Set(types)],
    files: namedMedia(version.test).map((item) => ({ ...item, present: present.has(item.name) })),
    laterRelease: laterReleaseParts(version.test),
    createdAt: found.createdAt,
  };
}

/** One Test as its page shows it; null for an unknown or malformed id. */
export async function testForAdmin(db: Executor, testId: string): Promise<AdminTest | null> {
  if (!z.uuid().safeParse(testId).success) return null;
  const [found] = await db.select().from(tests).where(eq(tests.id, testId));
  const version = (await latestVersions(db, [testId])).get(testId);
  if (found === undefined || version === undefined) return null;
  const shown = (await shownOf(db, [version])).get(version.versionId);
  const taken = await timesTakenOf(db, [testId]);
  return shown === undefined ? null : adminTestOf(found, version, shown, taken.get(testId) ?? 0);
}

export { latestVersions, mediaNames, timesTakenOf };
export type { Latest };

export type ImportRecord = {
  readonly id: string;
  readonly importedBy: string;
  readonly importedAt: Date;
  readonly sourceName: string;
  readonly accepted: number;
  readonly drafts: number;
  readonly refused: number;
};

/** The latest imports, newest first: who, when, and what was accepted or refused (story 214). */
export async function recentImports(db: Executor, limit = 10): Promise<readonly ImportRecord[]> {
  return db
    .select({
      id: testImports.id,
      importedBy: testImports.importedBy,
      importedAt: testImports.importedAt,
      sourceName: testImports.sourceName,
      accepted: testImports.accepted,
      drafts: testImports.drafts,
      refused: testImports.refused,
    })
    .from(testImports)
    .orderBy(desc(testImports.importedAt))
    .limit(limit);
}
