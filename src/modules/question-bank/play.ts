import type { Executor } from "@/lib/db";
import { readAddress, type FileStorage } from "@/modules/files";

import type { PartRecording } from "./recordings";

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
