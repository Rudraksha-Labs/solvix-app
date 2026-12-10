import { eq } from "drizzle-orm";
import { z } from "zod";

import type { Executor } from "@/lib/db";
import { importLimitOf } from "@/lib/forms/test-import";
import { namedMedia } from "@/lib/test-format";
import { zipFiles, type ZipFile } from "@/lib/zip";
import { fileBytes, type FileStorage } from "@/modules/files";

import { realEnding } from "./check-folder";
import type { FormatDownload } from "./kit";
import { latestVersions, type Latest } from "./reads";
import { testMedia } from "./tables";

/**
 * Downloading a Test (story 230): its newest version as a folder in the Standard Test Format,
 * `test.json` with the pictures and recordings it names, zipped. The folder imports again
 * unchanged. Only Admins reach it; the zip holds the accepted answers.
 */

const FOLDER_MAX = 60;

/** A folder name from the title: lower-case words joined by dashes. */
export function folderName(title: string): string {
  const words = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, FOLDER_MAX)
    .replace(/^-+|-+$/g, "");
  return words === "" ? "test" : words;
}

/** The kept files the version has, by the name the Test uses. */
async function keptFiles(db: Executor, versionId: string): Promise<ReadonlyMap<string, string>> {
  const rows = await db
    .select({ name: testMedia.name, fileId: testMedia.fileId })
    .from(testMedia)
    .where(eq(testMedia.versionId, versionId));
  return new Map(rows.map((row) => [row.name, row.fileId]));
}

/** The pictures and recordings the version names and has, under the folder. */
async function mediaFiles(
  db: Executor,
  storage: FileStorage,
  latest: Latest,
  folder: string,
): Promise<ZipFile[]> {
  const kept = await keptFiles(db, latest.versionId);
  const files: ZipFile[] = [];
  for (const item of namedMedia(latest.test)) {
    const fileId = kept.get(item.name);
    const bytes =
      fileId === undefined ? null : await fileBytes(db, storage, fileId, importLimitOf(item.kind));
    if (bytes !== null) files.push({ name: `${folder}/${item.name}`, bytes });
  }
  return files;
}

/** The Test as a zip folder; null for an unknown Test. A missing file is left out, as named. */
export async function exportTest(
  db: Executor,
  storage: FileStorage,
  testId: string,
): Promise<FormatDownload | null> {
  if (!z.uuid().safeParse(testId).success) return null;
  const latest = (await latestVersions(db, [testId])).get(testId);
  if (latest === undefined) return null;
  const folder = folderName(latest.test.title);
  const json = new TextEncoder().encode(`${JSON.stringify(latest.test, null, 2)}\n`);
  const media = await mediaFiles(db, storage, latest, folder);
  return {
    fileName: `${folder}.zip`,
    bytes: zipFiles([{ name: `${folder}/test.json`, bytes: json }, ...media]),
  };
}

const PICTURE_TYPES: Readonly<Record<string, KeptPicture["mediaType"]>> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
};

/** A picture a Test Version keeps, with its real type (read from its bytes, never its name). */
export type KeptPicture = {
  readonly bytes: Uint8Array;
  readonly mediaType: "image/png" | "image/jpeg" | "image/webp";
};

/**
 * A picture a Test Version names, as kept (owner, 9 December 2026: a Writing task's picture is
 * sent to the AI Provider with the answer). Null when the version keeps no such picture, it is
 * over the picture limit, or its bytes are not a PNG, JPG or WebP picture.
 */
export async function keptPicture(
  db: Executor,
  storage: FileStorage,
  input: { readonly versionId: string; readonly name: string },
): Promise<KeptPicture | null> {
  const fileId = (await keptFiles(db, input.versionId)).get(input.name);
  if (fileId === undefined) return null;
  const bytes = await fileBytes(db, storage, fileId, importLimitOf("image"));
  const mediaType = bytes === null ? undefined : PICTURE_TYPES[realEnding(bytes) ?? ""];
  return bytes === null || mediaType === undefined ? null : { bytes, mediaType };
}
