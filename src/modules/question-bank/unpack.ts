import { IMPORT_LIMITS, importKindOf, importLimitOf } from "@/lib/forms/test-import";
import { entryPieces, type ZipEntry } from "@/lib/zip/server";

import type { Folder } from "./folders";

/**
 * Unpacking a zip's files into memory, never onto disk (README section 3). Each file stops at
 * one byte past its own limit, so a picture that is too large, or a bomb claiming to be small,
 * never grows further; the whole zip stops the moment its real unpacked size passes the limit.
 */

/** A file read up to one byte past its limit: `over` says it passed it. */
export type Unpacked =
  | { readonly ok: true; readonly bytes: Uint8Array; readonly over: boolean }
  | { readonly ok: false };

function limitFor(base: string): number {
  const kind = importKindOf(base);
  return kind === null ? 0 : importLimitOf(kind);
}

/** Reads an entry, stopping as soon as it holds more than `limit` bytes. */
export async function unpackEntry(
  zip: Uint8Array,
  entry: ZipEntry,
  limit: number,
): Promise<Unpacked> {
  const pieces: Uint8Array[] = [];
  let size = 0;
  try {
    for await (const piece of entryPieces(zip, entry)) {
      pieces.push(piece);
      size += piece.byteLength;
      if (size > limit) break;
    }
  } catch {
    return { ok: false };
  }
  const bytes = new Uint8Array(Buffer.concat(pieces)).subarray(0, limit + 1);
  return { ok: true, bytes, over: size > limit };
}

/** How many bytes an entry unpacks to, counted up to `cap` and no further; null if unreadable. */
async function countEntry(zip: Uint8Array, entry: ZipEntry, cap: number): Promise<number | null> {
  let size = 0;
  try {
    for await (const piece of entryPieces(zip, entry)) {
      size += piece.byteLength;
      if (size >= cap) return cap;
    }
  } catch {
    return null;
  }
  return size;
}

/**
 * Whether everything to be read unpacks within the zip's limit, counting real bytes without
 * keeping them, and stopping the moment the total passes. A file over its own limit counts as
 * one byte past it, as it is read later. Read once, before anything is kept, so a zip refused
 * for its size keeps nothing.
 */
export async function unpacksWithinLimit(
  zip: Uint8Array,
  folders: readonly Folder[],
): Promise<boolean> {
  let total = 0;
  for (const [base, entry] of folders.flatMap((folder) => [...folder.entries])) {
    const left = IMPORT_LIMITS.unpackedBytes - total;
    total += (await countEntry(zip, entry, Math.min(limitFor(base), left) + 1)) ?? 0;
    if (total > IMPORT_LIMITS.unpackedBytes) return false;
  }
  return true;
}

/** A folder's files by name, each read to its limit; null for one that cannot be unpacked. */
export async function unpackFolder(
  zip: Uint8Array,
  folder: Folder,
): Promise<ReadonlyMap<string, Unpacked>> {
  const files = new Map<string, Unpacked>();
  for (const [base, entry] of folder.entries)
    files.set(base, await unpackEntry(zip, entry, limitFor(base)));
  return files;
}
