import { and, desc, eq, sql } from "drizzle-orm";
import { z } from "zod";

import type { Database, Executor } from "@/lib/db";
import { checkTest, testFileSchema, type TestFile } from "@/lib/test-format";

import { lockedTest, record, type ChangeInput } from "./changes";
import { versionProblems } from "./problems";
import { latestVersions, type Latest } from "./reads";
import { addVersion } from "./save";
import { testMedia, tests, testVersions } from "./tables";

/**
 * Test Versions (story 228; spec, Data): a version once taken is never changed, so every Result
 * shows the questions as they were. A change to a Test that has been taken makes the next
 * version, carrying its files; an untaken one is changed in place, unless it is the version
 * Students of a published Test start. Attempts start on the newest complete version of a
 * published Test, so Students keep the last complete version while a change is unfinished
 * (prototype: a Test's page); that start is counted here (story 209).
 */

const idSchema = z.uuid();

export type StartedVersion = { readonly versionId: string; readonly test: TestFile };

export type HeldVersion = {
  readonly testId: string;
  readonly number: number;
  readonly test: TestFile;
};

/**
 * Whether a version can be taken: complete, with every file it names (README section 11), and no
 * recording found broken (ticket 26).
 */
async function complete(db: Executor, version: Latest): Promise<boolean> {
  return (await versionProblems(db, version, "take")).length === 0;
}

/** The newest complete version of the Test, or null when it has none. */
export async function liveVersion(db: Executor, testId: string): Promise<Latest | null> {
  const rows = await db
    .select()
    .from(testVersions)
    .where(eq(testVersions.testId, testId))
    .orderBy(desc(testVersions.number));
  for (const row of rows) {
    const version = {
      versionId: row.id,
      number: row.number,
      test: testFileSchema.parse(row.content),
      timesTaken: row.timesTaken,
    };
    if (await complete(db, version)) return version;
  }
  return null;
}

/**
 * The version a new Attempt is taken on (for the Attempts module, inside its start's
 * transaction): the newest complete version of a published Test, counted as taken. Null for a
 * Draft, a Hidden Test or an unknown one, so no new Attempt can start on it (story 227).
 */
export async function startVersion(db: Executor, testId: string): Promise<StartedVersion | null> {
  const test = await lockedTest(db, testId);
  if (test?.state !== "published") return null;
  const live = await liveVersion(db, testId);
  if (live === null) return null;
  await db
    .update(testVersions)
    .set({ timesTaken: sql`${testVersions.timesTaken} + 1` })
    .where(eq(testVersions.id, live.versionId));
  return { versionId: live.versionId, test: live.test };
}

/**
 * Uncounts a start (story 108): the Attempts module cancelled an Attempt whose Listening
 * recording could not be played before it ever started.
 */
export async function unstartVersion(db: Executor, versionId: string): Promise<void> {
  await db
    .update(testVersions)
    .set({ timesTaken: sql`greatest(${testVersions.timesTaken} - 1, 0)` })
    .where(eq(testVersions.id, versionId));
}

/** The kept file a version names under this name (a Listening recording); null when it has none. */
export async function versionFile(
  db: Executor,
  versionId: string,
  name: string,
): Promise<string | null> {
  const [row] = await db
    .select({ fileId: testMedia.fileId })
    .from(testMedia)
    .where(and(eq(testMedia.versionId, versionId), eq(testMedia.name, name)));
  return row?.fileId ?? null;
}

/**
 * The Test a Student may start, as its start page shows it (story 70), without counting it: the
 * newest complete version of a published Test. Null for a Draft, a Hidden Test or an unknown id.
 */
export async function publishedTest(db: Executor, testId: string): Promise<HeldVersion | null> {
  if (!idSchema.safeParse(testId).success) return null;
  const [test] = await db.select({ state: tests.state }).from(tests).where(eq(tests.id, testId));
  if (test?.state !== "published") return null;
  const live = await liveVersion(db, testId);
  return live === null ? null : { testId, number: live.number, test: live.test };
}

/** One version as it was taken, for a Result (story 228); null for an unknown id. */
export async function testVersion(db: Executor, versionId: string): Promise<HeldVersion | null> {
  if (!idSchema.safeParse(versionId).success) return null;
  const [row] = await db.select().from(testVersions).where(eq(testVersions.id, versionId));
  if (row === undefined) return null;
  return { testId: row.testId, number: row.number, test: testFileSchema.parse(row.content) };
}

/**
 * Whether the newest version may be changed in place: untaken, and not what Students start, unless
 * what replaces it is complete too (so an Admin saving a finished change as they type does not
 * make a version each time; ticket 29).
 */
async function changeable(tx: Executor, latest: Latest, next: TestFile, published: boolean) {
  if (latest.timesTaken > 0) return false;
  if (!published || !(await complete(tx, latest))) return true;
  return complete(tx, { ...latest, test: next });
}

/**
 * The version a change is written to: the newest one while it may be changed in place,
 * otherwise a new one after it with the same content and files. Answers its id.
 */
export async function editableVersion(
  tx: Executor,
  test: { readonly id: string; readonly state: string },
  at: Date,
  next?: TestFile,
): Promise<string> {
  const testId = test.id;
  const latest = (await latestVersions(tx, [testId])).get(testId);
  if (latest === undefined) throw new Error("The Test has no version.");
  if (await changeable(tx, latest, next ?? latest.test, test.state === "published"))
    return latest.versionId;
  return addVersion(tx, {
    testId,
    number: latest.number + 1,
    content: latest.test,
    at,
    filesFrom: latest.versionId,
  });
}

/** Writes content to the version the rule gives; answers that version's id and number. */
export async function writeContent(
  tx: Executor,
  test: { readonly id: string; readonly state: string },
  content: TestFile,
  at: Date,
): Promise<{ readonly versionId: string; readonly number: number }> {
  const versionId = await editableVersion(tx, test, at, content);
  const [saved] = await tx
    .update(testVersions)
    .set({ content })
    .where(and(eq(testVersions.id, versionId), eq(testVersions.timesTaken, 0)))
    .returning({ number: testVersions.number });
  if (saved === undefined) throw new Error("The Test Version was not saved.");
  return { versionId, number: saved.number };
}

export type SaveContentInput = ChangeInput & {
  /** The Test in the Standard Test Format, as the entry form sends it; checked here. */
  readonly content: unknown;
};

export type SaveContentResult =
  | { readonly ok: true; readonly version: number }
  | { readonly ok: false; readonly reason: "not_found" }
  | { readonly ok: false; readonly reason: "refused"; readonly problems: readonly string[] };

const LOCKED = "The Module and the Test Kind cannot be changed.";

/**
 * Saves a Test's content (the entry form, ticket 29): checked against the format, its Module and
 * Test Kind kept, written to the version the rule above gives. Answers the version's number.
 */
export async function saveTestContent(
  db: Database,
  input: SaveContentInput,
): Promise<SaveContentResult> {
  const checked = checkTest(input.content);
  return db.transaction(async (tx) => {
    const test = await lockedTest(tx, input.testId);
    if (test === null) return { ok: false, reason: "not_found" };
    if (!checked.ok) return { ok: false, reason: "refused", problems: checked.problems };
    if (checked.test.module !== test.module || checked.test.kind !== test.kind)
      return { ok: false, reason: "refused", problems: [LOCKED] };
    const saved = await writeContent(tx, test, checked.test, input.at);
    await tx
      .update(tests)
      .set({ title: checked.test.title, updatedAt: input.at })
      .where(eq(tests.id, input.testId));
    await record(tx, input, "changed the Test's content");
    return { ok: true, version: saved.number };
  });
}
