import { eq } from "drizzle-orm";
import { z } from "zod";

import type { Database } from "@/lib/db";
import { importLimitOf } from "@/lib/forms/test-import";
import { missingMedia, namedMedia, type NamedMedia } from "@/lib/test-format";
import type { FileStorage, Uploader } from "@/modules/files";

import { fileProblems } from "./check-folder";
import { lockedTest } from "./changes";
import { latestVersions, mediaNames } from "./reads";
import { keepMedia, linkMedia } from "./save";
import { tests } from "./tables";
import { editableVersion } from "./versions";

/**
 * Adding a missing file from the Test's page (story 213): only a file the Test names and does
 * not have yet, checked exactly as an import checks it, then kept and linked to the Test.
 */

export type AddFileResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly reason: "not_found" | "not_missing" }
  | { readonly ok: false; readonly reason: "refused"; readonly problems: readonly string[] };

export type AddFileInput = {
  readonly admin: Uploader;
  readonly testId: string;
  /** The name the Test uses for the file; only a name it is missing is accepted. */
  readonly name: string;
  readonly stream: AsyncIterable<Uint8Array>;
  readonly at: Date;
};

/** Reads at most one byte past the limit. */
export async function readUpTo(
  stream: AsyncIterable<Uint8Array>,
  limit: number,
): Promise<{ bytes: Uint8Array; over: boolean }> {
  const pieces: Uint8Array[] = [];
  let size = 0;
  for await (const piece of stream) {
    pieces.push(piece);
    size += piece.byteLength;
    if (size > limit) break;
  }
  return {
    bytes: new Uint8Array(Buffer.concat(pieces)).subarray(0, limit + 1),
    over: size > limit,
  };
}

type Missing = { readonly file: NamedMedia };

/** The file the Test names under this name and does not have yet; null otherwise. */
async function missingFile(
  db: Database,
  testId: string,
  name: string,
): Promise<Missing | "not_found" | null> {
  if (!z.uuid().safeParse(testId).success) return "not_found";
  const version = (await latestVersions(db, [testId])).get(testId);
  if (version === undefined) return "not_found";
  const present =
    (await mediaNames(db, [version.versionId])).get(version.versionId) ?? new Set<string>();
  const file = namedMedia(version.test).find((item) => item.name === name);
  if (file === undefined || !missingMedia(version.test, present).includes(name)) return null;
  return { file };
}

/**
 * Adds one of the Test's missing files to its newest version, or to a new version when the
 * newest has been taken (story 228).
 */
export async function addMissingFile(
  db: Database,
  storage: FileStorage,
  input: AddFileInput,
): Promise<AddFileResult> {
  const missing = await missingFile(db, input.testId, input.name);
  if (missing === "not_found") return { ok: false, reason: "not_found" };
  if (missing === null) return { ok: false, reason: "not_missing" };
  const read = await readUpTo(input.stream, importLimitOf(missing.file.kind));
  const problems = fileProblems(missing.file.name, { ok: true, ...read });
  if (problems.length > 0) return { ok: false, reason: "refused", problems };
  const kept = await keepMedia(
    { db, storage, admin: input.admin, at: input.at },
    { ...missing.file, bytes: read.bytes },
  );
  if (!kept.ok) return { ok: false, reason: "refused", problems: [kept.problem] };
  await db.transaction(async (tx) => {
    const test = await lockedTest(tx, input.testId);
    if (test === null) throw new Error("The Test is gone.");
    await linkMedia(tx, await editableVersion(tx, test, input.at), kept.media, input.at);
    await tx.update(tests).set({ updatedAt: input.at }).where(eq(tests.id, input.testId));
  });
  return { ok: true };
}
