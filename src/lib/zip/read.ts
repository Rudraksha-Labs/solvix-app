import "server-only";

import { Readable } from "node:stream";
import { createInflateRaw } from "node:zlib";

/**
 * Reads a zip held in memory, never unpacking it onto disk (ticket 17; README section 3). Its
 * list of files is read from the zip's own directory first, so a name that climbs out of its
 * folder, starts at the root or is a link refuses the whole zip before anything is read; each
 * file is then unpacked as a stream that stops the moment it passes its limit, counting what it
 * really holds, whatever the zip claims. Names are only ever labels, never paths.
 */

export type ZipEntry = {
  readonly name: string;
  readonly method: number;
  readonly compressedSize: number;
  /** The size the zip claims; a zip bomb lies, so reading counts the real bytes. */
  readonly claimedSize: number;
  readonly localOffset: number;
  readonly encrypted: boolean;
  /** The file's kind and permissions, as Unix tools write them: a link is refused. */
  readonly mode: number;
};

export type ZipLimits = { readonly maxFiles: number; readonly maxUnpacked: number };

export type ZipRefusal =
  | { readonly reason: "unreadable" }
  | { readonly reason: "too_many_files"; readonly count: number }
  | { readonly reason: "too_large_unpacked" }
  | { readonly reason: "unsafe_path" | "link"; readonly name: string };

export type ZipListing =
  | { readonly ok: true; readonly entries: readonly ZipEntry[] }
  | ({ readonly ok: false } & ZipRefusal);

const END = 0x06054b50;
const CENTRAL = 0x02014b50;
const LOCAL = 0x04034b50;
const LINK = 0o120000;
const TYPE_BITS = 0o170000;

const view = (bytes: Uint8Array): DataView =>
  new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

/** Where the end record starts: searched back from the end, past a comment of up to 64 KB. */
function endRecordAt(bytes: Uint8Array): number {
  const data = view(bytes);
  const lowest = Math.max(0, bytes.byteLength - 22 - 0xffff);
  for (let at = bytes.byteLength - 22; at >= lowest; at -= 1)
    if (data.getUint32(at, true) === END) return at;
  return -1;
}

type Directory = { readonly count: number; readonly offset: number; readonly size: number };

function directoryOf(bytes: Uint8Array): Directory | null {
  const at = endRecordAt(bytes);
  if (at < 0) return null;
  const data = view(bytes);
  const directory = {
    count: data.getUint16(at + 10, true),
    size: data.getUint32(at + 12, true),
    offset: data.getUint32(at + 16, true),
  };
  // A zip64 marker, or a directory that does not fit: not a zip Solvix reads.
  if (directory.count === 0xffff || directory.offset + directory.size > at) return null;
  return directory;
}

const decoder = new TextDecoder("utf-8");

type Read = { readonly entry: ZipEntry; readonly next: number };

function entryAt(bytes: Uint8Array, at: number): Read | null {
  const data = view(bytes);
  if (at + 46 > bytes.byteLength || data.getUint32(at, true) !== CENTRAL) return null;
  const nameLength = data.getUint16(at + 28, true);
  const skip = nameLength + data.getUint16(at + 30, true) + data.getUint16(at + 32, true);
  const entry = {
    name: decoder.decode(bytes.subarray(at + 46, at + 46 + nameLength)),
    method: data.getUint16(at + 10, true),
    encrypted: (data.getUint16(at + 8, true) & 1) === 1,
    compressedSize: data.getUint32(at + 20, true),
    claimedSize: data.getUint32(at + 24, true),
    mode: data.getUint32(at + 38, true) >>> 16,
    localOffset: data.getUint32(at + 42, true),
  };
  return { entry, next: at + 46 + skip };
}

/** Every entry of the zip's directory, in order, or null when it cannot be read. */
function entriesOf(bytes: Uint8Array): ZipEntry[] | null {
  const directory = directoryOf(bytes);
  if (directory === null) return null;
  const entries: ZipEntry[] = [];
  let at = directory.offset;
  while (entries.length < directory.count) {
    const read = entryAt(bytes, at);
    if (read === null) return null;
    entries.push(read.entry);
    at = read.next;
  }
  return entries;
}

/** A name that climbs out of its folder, starts at the root or names a drive (check.py's rule). */
export function unsafeName(name: string): boolean {
  return (
    name.startsWith("/") ||
    name.includes("\\") ||
    name.includes("\0") ||
    name.split("/").includes("..") ||
    /^[A-Za-z]:/.test(name)
  );
}

const isFolder = (entry: ZipEntry): boolean => entry.name.endsWith("/");

function pathRefusal(entries: readonly ZipEntry[]): ZipRefusal | null {
  const unsafe = entries.find((entry) => unsafeName(entry.name));
  if (unsafe !== undefined) return { reason: "unsafe_path", name: unsafe.name };
  const link = entries.find((entry) => (entry.mode & TYPE_BITS) === LINK);
  return link === undefined ? null : { reason: "link", name: link.name };
}

/** The files of a zip, or why the whole zip is refused. */
export function listZip(bytes: Uint8Array, limits: ZipLimits): ZipListing {
  const all = entriesOf(bytes);
  if (all === null) return { ok: false, reason: "unreadable" };
  const files = all.filter((entry) => !isFolder(entry));
  if (files.length > limits.maxFiles)
    return { ok: false, reason: "too_many_files", count: files.length };
  if (files.reduce((total, entry) => total + entry.claimedSize, 0) > limits.maxUnpacked)
    return { ok: false, reason: "too_large_unpacked" };
  const refusal = pathRefusal(all);
  if (refusal !== null) return { ok: false, ...refusal };
  return { ok: true, entries: files };
}

/** The packed bytes of an entry, found through its local header. */
function packedBytes(bytes: Uint8Array, entry: ZipEntry): Uint8Array | null {
  const data = view(bytes);
  const at = entry.localOffset;
  if (at + 30 > bytes.byteLength || data.getUint32(at, true) !== LOCAL) return null;
  const start = at + 30 + data.getUint16(at + 26, true) + data.getUint16(at + 28, true);
  const end = start + entry.compressedSize;
  return end > bytes.byteLength ? null : bytes.subarray(start, end);
}

const PIECE = 64 * 1024;

async function* storedPieces(packed: Uint8Array): AsyncGenerator<Uint8Array> {
  for (let at = 0; at < packed.byteLength; at += PIECE) {
    await Promise.resolve();
    yield packed.subarray(at, at + PIECE);
  }
}

async function* inflatedPieces(packed: Uint8Array): AsyncGenerator<Uint8Array> {
  const inflater = Readable.from([packed]).pipe(createInflateRaw());
  for await (const piece of inflater) {
    if (!(piece instanceof Uint8Array)) throw new Error("unexpected piece");
    yield piece;
  }
}

/**
 * An entry's bytes as a stream of pieces, as they unpack; stopping the loop stops unpacking.
 * Throws for an entry that is encrypted, damaged or packed in a way Solvix does not read.
 */
export function entryPieces(bytes: Uint8Array, entry: ZipEntry): AsyncIterable<Uint8Array> {
  const packed = packedBytes(bytes, entry);
  if (packed === null || entry.encrypted || (entry.method !== 0 && entry.method !== 8))
    throw new ZipEntryError();
  return entry.method === 0 ? storedPieces(packed) : inflatedPieces(packed);
}

export class ZipEntryError extends Error {
  constructor() {
    super("This file inside the zip cannot be read.");
    this.name = "ZipEntryError";
  }
}
