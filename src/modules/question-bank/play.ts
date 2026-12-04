import { and, eq } from "drizzle-orm";
import { z } from "zod";

import type { Executor } from "@/lib/db";
import { readAddress, type FileStorage } from "@/modules/files";

import { latestVersions } from "./reads";
import type { PartRecording } from "./recordings";
import { testMedia } from "./tables";

/**
 * Playing a recording from the Test's page (story 220): a short-lived address for each kept audio
 * file, for Admins only (the caller is the admin page, behind the admin guard). A YouTube part
 * needs none: its player is YouTube's own.
 */
export type RecordingAddress = { readonly part: number; readonly url: string };

export async function recordingAddresses(
  db: Executor,
  storage: FileStorage,
  input: { readonly parts: readonly PartRecording[]; readonly at: Date },
): Promise<readonly RecordingAddress[]> {
  const playable = input.parts.flatMap((part) =>
    part.source === "audio" && part.fileId !== null && part.state === "plays"
      ? [{ part: part.part, fileId: part.fileId }]
      : [],
  );
  const signed = await Promise.all(
    playable.map(async ({ part, fileId }) => {
      const address = await readAddress(db, storage, { fileId, at: input.at, mayRead: () => true });
      return address === null ? [] : [{ part, url: address.url }];
    }),
  );
  return signed.flat();
}

/**
 * Seeing a Test's pictures from its page (stories 221 and 222; ticket 28): a short-lived address
 * for each picture its newest version has, by the name the Test uses. For Admins only (the caller
 * is the admin page, behind the admin guard); none for an unknown or malformed id.
 */
export type PictureAddress = { readonly name: string; readonly url: string };

export async function pictureAddresses(
  db: Executor,
  storage: FileStorage,
  input: { readonly testId: string; readonly at: Date },
): Promise<readonly PictureAddress[]> {
  if (!z.uuid().safeParse(input.testId).success) return [];
  const version = (await latestVersions(db, [input.testId])).get(input.testId);
  if (version === undefined) return [];
  const pictures = await db
    .select({ name: testMedia.name, fileId: testMedia.fileId })
    .from(testMedia)
    .where(and(eq(testMedia.versionId, version.versionId), eq(testMedia.kind, "image")))
    .orderBy(testMedia.name);
  const signed = await Promise.all(
    pictures.map(async ({ name, fileId }) => {
      const address = await readAddress(db, storage, { fileId, at: input.at, mayRead: () => true });
      return address === null ? [] : [{ name, url: address.url }];
    }),
  );
  return signed.flat();
}
