import { and, eq, isNull } from "drizzle-orm";

import type { Executor } from "@/lib/db";

import { after, idSchema, rowById, storedOf, type FileFacts, type Uploader } from "./rows";
import type { FileStorage } from "./storage";
import { files } from "./tables";

/**
 * Reading kept files (stories 164 and 172): their facts, attaching one to what it belongs to, and
 * a short-lived address on the store, given only after the calling module's own check. No file is
 * ever served from the application's own origin.
 */

export type ReadAddress = { readonly url: string; readonly expiresAt: Date };

const READ_SECONDS = 5 * 60;
/** A recording is played through a whole Listening test, so its address lasts longer. */
const AUDIO_READ_SECONDS = 60 * 60;

/** A kept file, or null for one unknown or not yet checked. */
export async function fileFacts(db: Executor, fileId: string): Promise<FileFacts | null> {
  const row = await rowById(db, fileId);
  return row === null ? null : (storedOf(row)?.facts ?? null);
}

/** Marks a kept file as belonging to something, so it is never removed as forgotten. */
export async function attachFile(db: Executor, fileId: string, at: Date): Promise<boolean> {
  if (!idSchema.safeParse(fileId).success) return false;
  const attached = await db
    .update(files)
    .set({ attachedAt: at })
    .where(and(eq(files.id, fileId), eq(files.state, "stored"), isNull(files.attachedAt)))
    .returning({ id: files.id });
  if (attached.length > 0) return true;
  return (await fileFacts(db, fileId))?.attached === true;
}

/**
 * A short-lived address on the store to read a kept file, given only when the calling module's
 * check (`mayRead`) allows this reader; null for a file unknown, unchecked or not allowed alike.
 * It lasts five minutes, an hour for a recording, or `seconds` (at most an hour) when the caller
 * shows the file longer (a payment picture in a pop-up left open, a picture in a running test).
 */
export async function readAddress(
  db: Executor,
  storage: FileStorage,
  input: {
    readonly fileId: string;
    readonly at: Date;
    readonly mayRead: (file: FileFacts) => boolean;
    readonly seconds?: number;
  },
): Promise<ReadAddress | null> {
  const row = await rowById(db, input.fileId);
  const file = row === null ? null : storedOf(row);
  if (file === null || !input.mayRead(file.facts)) return null;
  const usual = file.facts.kind === "audio" ? AUDIO_READ_SECONDS : READ_SECONDS;
  const seconds = Math.min(input.seconds ?? usual, AUDIO_READ_SECONDS);
  const url = await storage.signRead(file.key, {
    contentType: file.facts.contentType,
    disposition: file.facts.format === "pdf" ? "attachment" : "inline",
    expiresInSeconds: seconds,
  });
  return { url, expiresAt: after(input.at, seconds) };
}

/** The usual check for proofs and screenshots (stories 164 and 172): its uploader or any Admin. */
export function uploaderOrAdmin(reader: Uploader): (file: FileFacts) => boolean {
  return (file) => reader.role === "admin" || file.uploadedBy === reader.userId;
}

/**
 * Forgets a kept file that was never attached (ticket 17: a Test refused part way through its
 * import keeps nothing): its object and its record. An attached file is never discarded.
 */
export async function discardFile(
  db: Executor,
  storage: FileStorage,
  fileId: string,
): Promise<boolean> {
  const row = await rowById(db, fileId);
  const file = row === null ? null : storedOf(row);
  if (file === null || file.facts.attached) return false;
  await storage.remove([file.key]);
  await db.delete(files).where(and(eq(files.id, fileId), isNull(files.attachedAt)));
  return true;
}

/**
 * A kept file's bytes, for a module that sends the file itself after its own check (a Test's
 * download, ticket 18); null for a file unknown, unchecked, missing from the store or larger
 * than `maxBytes`.
 */
export async function fileBytes(
  db: Executor,
  storage: FileStorage,
  fileId: string,
  maxBytes: number,
): Promise<Uint8Array | null> {
  const row = await rowById(db, fileId);
  const file = row === null ? null : storedOf(row);
  if (file === null) return null;
  const read = await storage.read(file.key, maxBytes);
  return read.found && !read.tooLarge ? read.bytes : null;
}

/**
 * Forgets a kept file that what it belonged to no longer needs (a deleted Test, ticket 18): its
 * object and its record, attached or not. The calling module decides that nothing uses it.
 */
export async function releaseFile(
  db: Executor,
  storage: FileStorage,
  fileId: string,
): Promise<boolean> {
  const row = await rowById(db, fileId);
  const file = row === null ? null : storedOf(row);
  if (file === null) return false;
  await storage.remove([file.key]);
  await db.delete(files).where(eq(files.id, fileId));
  return true;
}

/**
 * Whether a kept file is still in the store (ticket 26: the daily check of Listening recordings):
 * reads at most one byte. False for a file unknown or gone; null when the store cannot be reached,
 * so nothing is marked broken on a bad day.
 */
export async function fileStillKept(
  db: Executor,
  storage: FileStorage,
  fileId: string,
): Promise<boolean | null> {
  const row = await rowById(db, fileId);
  const file = row === null ? null : storedOf(row);
  if (file === null) return false;
  try {
    return (await storage.read(file.key, 0)).found;
  } catch {
    return null;
  }
}
