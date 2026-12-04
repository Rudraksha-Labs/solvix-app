import { eq, sql } from "drizzle-orm";

import type { Database, Executor } from "@/lib/db";
import type { TestFile } from "@/lib/test-format";
import {
  attachFile,
  discardFile,
  storeStream,
  type FileStorage,
  type StoreRefusal,
  type Uploader,
} from "@/modules/files";

import type { MediaToKeep } from "./check-folder";
import { testMedia, tests, testVersions } from "./tables";

/**
 * Keeping an accepted Test (story 211): each picture and recording stored privately by the Files
 * module under a random name, then the Test, its first version and its media links in one
 * transaction, the files attached in the same one. A Test whose file is refused keeps nothing.
 */

export type KeptMedia = {
  readonly name: string;
  readonly kind: MediaToKeep["kind"];
  readonly fileId: string;
};

type Kept =
  | { readonly ok: true; readonly media: readonly KeptMedia[] }
  | { readonly ok: false; readonly problem: string };

const REFUSAL_WORDS: Readonly<Record<StoreRefusal, string>> = {
  not_allowed: "only an Admin may add it",
  not_found: "it could not be kept",
  not_uploaded: "it could not be kept",
  too_large: "it is too large",
  wrong_type: "its contents are not a picture or recording Solvix accepts",
  damaged: "it is damaged, or does not play as a recording",
};

/** Why a file was not kept, in words. */
export function keepProblem(name: string, reason: StoreRefusal): string {
  return `"${name}" was refused: ${REFUSAL_WORDS[reason]}`;
}

async function* once(bytes: Uint8Array): AsyncGenerator<Uint8Array> {
  await Promise.resolve();
  yield bytes;
}

type Keeping = {
  readonly db: Database;
  readonly storage: FileStorage;
  readonly admin: Uploader;
  readonly at: Date;
};

/** Keeps one file through the Files module: checked by its content, re-encoded if a picture. */
export async function keepMedia(keeping: Keeping, item: MediaToKeep): Promise<Kept> {
  const stored = await storeStream(keeping.db, keeping.storage, {
    uploader: keeping.admin,
    kind: item.kind,
    stream: once(item.bytes),
    at: keeping.at,
  });
  if (!stored.ok) return { ok: false, problem: keepProblem(item.name, stored.reason) };
  return { ok: true, media: [{ name: item.name, kind: item.kind, fileId: stored.file.id }] };
}

/** Keeps every file, or none: one refused file forgets those already kept. */
export async function keepAllMedia(keeping: Keeping, items: readonly MediaToKeep[]): Promise<Kept> {
  const kept: KeptMedia[] = [];
  for (const item of items) {
    const result = await keepMedia(keeping, item);
    if (!result.ok) {
      await Promise.all(kept.map((file) => discardFile(keeping.db, keeping.storage, file.fileId)));
      return result;
    }
    kept.push(...result.media);
  }
  return { ok: true, media: kept };
}

/**
 * Links kept files to a version and attaches them, inside the caller's transaction. A name the
 * version already links (an audio file found gone from the store, added again) takes the new
 * file.
 */
export async function linkMedia(
  tx: Executor,
  versionId: string,
  media: readonly KeptMedia[],
  at: Date,
): Promise<void> {
  if (media.length === 0) return;
  await tx
    .insert(testMedia)
    .values(media.map((item) => ({ versionId, ...item, addedAt: at })))
    .onConflictDoUpdate({
      target: [testMedia.versionId, testMedia.name],
      set: { fileId: sql`excluded.file_id`, addedAt: at },
    });
  await Promise.all(media.map((item) => attachFile(tx, item.fileId, at)));
}

/** Saves a checked Test as a Draft with its first version and media. Returns its id. */
export async function saveDraft(
  keeping: Keeping,
  test: TestFile,
  media: readonly KeptMedia[],
): Promise<string> {
  return keeping.db.transaction(async (tx) => {
    const [row] = await tx
      .insert(tests)
      .values({
        module: test.module,
        kind: test.kind,
        title: test.title,
        state: "draft",
        createdBy: keeping.admin.userId,
        createdAt: keeping.at,
        updatedAt: keeping.at,
      })
      .returning({ id: tests.id });
    if (row === undefined) throw new Error("The Test was not saved.");
    const [version] = await tx
      .insert(testVersions)
      .values({ testId: row.id, number: 1, content: test, createdAt: keeping.at })
      .returning({ id: testVersions.id });
    if (version === undefined) throw new Error("The Test Version was not saved.");
    await linkMedia(tx, version.id, media, keeping.at);
    return row.id;
  });
}

export type NewVersion = {
  readonly testId: string;
  readonly number: number;
  readonly content: TestFile;
  readonly at: Date;
  /** The version whose kept files the new one carries, by the same names (ticket 18). */
  readonly filesFrom: string;
};

/** Adds a version to a Test, carrying another version's files; answers its id. */
export async function addVersion(tx: Executor, version: NewVersion): Promise<string> {
  const [made] = await tx
    .insert(testVersions)
    .values({
      testId: version.testId,
      number: version.number,
      content: version.content,
      createdAt: version.at,
    })
    .returning({ id: testVersions.id });
  if (made === undefined) throw new Error("The Test Version was not saved.");
  const media = await tx.select().from(testMedia).where(eq(testMedia.versionId, version.filesFrom));
  if (media.length > 0)
    await tx.insert(testMedia).values(
      media.map(({ name, kind, fileId }) => ({
        name,
        kind,
        fileId,
        addedAt: version.at,
        versionId: made.id,
      })),
    );
  return made.id;
}

export type { Keeping };
