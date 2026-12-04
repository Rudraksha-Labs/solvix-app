import { eq, inArray } from "drizzle-orm";

import type { Database, Executor } from "@/lib/db";
import { releaseFile, type FileStorage } from "@/modules/files";

import { lockedTest, record, type ChangeInput } from "./changes";
import { latestVersions, timesTakenOf, type Latest } from "./reads";
import { addVersion } from "./save";
import { testMedia, tests, testVersions, testWorkMedia } from "./tables";
import { workFiles } from "./work-rows";

/**
 * Copying and deleting a Test (stories 229 and 231). A copy is a new Draft with the newest
 * version's content and the same kept files. A Test is deleted only while nobody has taken it;
 * its files go with it unless another Test still uses them.
 */

export type CopyResult =
  | { readonly ok: true; readonly testId: string }
  | { readonly ok: false; readonly reason: "not_found" };

export type DeleteResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly reason: "not_found" }
  | { readonly ok: false; readonly reason: "taken"; readonly timesTaken: number };

/** The format's longest title (README section 4). */
const TITLE_MAX = 120;

/** "Copy of …", kept within the format's longest title. */
export function copyTitle(title: string): string {
  return `Copy of ${title}`.slice(0, TITLE_MAX).trimEnd();
}

type Source = {
  readonly test: { readonly module: string; readonly kind: string };
  readonly latest: Latest;
};

/** The copy as a new Draft, with its first version and the same files; answers its id. */
async function newDraft(tx: Executor, from: Source, input: ChangeInput): Promise<string> {
  const title = copyTitle(from.latest.test.title);
  const [made] = await tx
    .insert(tests)
    .values({
      ...from.test,
      title,
      state: "draft",
      createdBy: input.adminId,
      createdAt: input.at,
      updatedAt: input.at,
    })
    .returning({ id: tests.id });
  if (made === undefined) throw new Error("The copy was not saved.");
  await addVersion(tx, {
    testId: made.id,
    number: 1,
    content: { ...from.latest.test, title },
    at: input.at,
    filesFrom: from.latest.versionId,
  });
  return made.id;
}

/** Copy a Test to start a new Draft from it (story 231); answers the copy's id. */
export async function copyTest(db: Database, input: ChangeInput): Promise<CopyResult> {
  return db.transaction(async (tx): Promise<CopyResult> => {
    const test = await lockedTest(tx, input.testId);
    const latest = test === null ? undefined : (await latestVersions(tx, [test.id])).get(test.id);
    if (test === null || latest === undefined) return { ok: false, reason: "not_found" };
    const testId = await newDraft(
      tx,
      { test: { module: test.module, kind: test.kind }, latest },
      input,
    );
    await record(tx, { ...input, testId }, "made the Test as a copy");
    return { ok: true, testId };
  });
}

/** The kept files of every version of the Test. */
async function filesOf(db: Executor, testId: string): Promise<readonly string[]> {
  const rows = await db
    .select({ fileId: testMedia.fileId })
    .from(testMedia)
    .innerJoin(testVersions, eq(testVersions.id, testMedia.versionId))
    .where(eq(testVersions.testId, testId));
  const uploaded = await workFiles(db, testId);
  return [...new Set([...rows, ...uploaded].map((row) => row.fileId))];
}

/** Lets go of the files no Test uses any more. */
async function releaseUnused(
  db: Database,
  storage: FileStorage,
  fileIds: readonly string[],
): Promise<void> {
  if (fileIds.length === 0) return;
  const used = await db
    .select({ fileId: testMedia.fileId })
    .from(testMedia)
    .where(inArray(testMedia.fileId, [...fileIds]))
    .union(
      db
        .select({ fileId: testWorkMedia.fileId })
        .from(testWorkMedia)
        .where(inArray(testWorkMedia.fileId, [...fileIds])),
    );
  const still = new Set(used.map((row) => row.fileId));
  for (const fileId of fileIds.filter((id) => !still.has(id)))
    await releaseFile(db, storage, fileId);
}

/** Delete a Test nobody has taken (story 229), with its versions and the files only it used. */
export async function deleteTest(
  db: Database,
  storage: FileStorage,
  input: ChangeInput,
): Promise<DeleteResult> {
  const deleted = await db.transaction(async (tx) => {
    const test = await lockedTest(tx, input.testId);
    if (test === null) return { ok: false, reason: "not_found" } as const;
    const timesTaken = (await timesTakenOf(tx, [test.id])).get(test.id) ?? 0;
    if (timesTaken > 0) return { ok: false, reason: "taken", timesTaken } as const;
    const fileIds = await filesOf(tx, test.id);
    await tx.delete(tests).where(eq(tests.id, test.id));
    await record(tx, input, "deleted the Test");
    return { ok: true, fileIds } as const;
  });
  if (!deleted.ok) return deleted;
  await releaseUnused(db, storage, deleted.fileIds);
  return { ok: true };
}
