import { randomUUID } from "node:crypto";

import { and, eq } from "drizzle-orm";

import type { Database } from "@/lib/db";
import {
  contentTypeOf,
  FILE_RULES,
  uploadRequestSchema,
  type FileKind,
  type UploadRequest,
} from "@/lib/forms/files";

import { collect } from "./collect";
import { contentDigest } from "./digests";
import { checkContent, type CheckedContent } from "./content";
import {
  after,
  kindSchema,
  rowById,
  storedOf,
  type FileFacts,
  type Row,
  type Uploader,
} from "./rows";
import type { FileStorage } from "./storage";
import { files } from "./tables";

/**
 * Private files (ticket 16; stories 164, 172 and 222; spec, Security). The browser uploads
 * straight to the store through a signed address; the server then checks the real content and
 * keeps it under a new random name (the upload's own key is never read from again). A server
 * reading a file itself (an import) stores it the same way. Nothing is named after the uploader's
 * file.
 */

export type UploadAddress = {
  readonly url: string;
  readonly method: "PUT";
  /** The upload must be sent with this Content-Type and exactly the size asked for. */
  readonly contentType: string;
  readonly expiresAt: Date;
};

export type RequestUploadResult =
  | { readonly ok: true; readonly fileId: string; readonly address: UploadAddress }
  | { readonly ok: false; readonly reason: "invalid" | "not_allowed" };

export type StoreRefusal =
  "not_allowed" | "not_found" | "not_uploaded" | "too_large" | "wrong_type" | "damaged";

export type StoreResult =
  | { readonly ok: true; readonly file: FileFacts }
  | { readonly ok: false; readonly reason: StoreRefusal };

/** Who may upload each kind: a Test's media by Admins; proofs and screenshots by Students. */
const UPLOADED_BY: Readonly<Record<FileKind, Uploader["role"]>> = {
  image: "admin",
  audio: "admin",
  proof: "student",
  screenshot: "student",
};

const UPLOAD_SECONDS = 10 * 60;

const newKey = (folder: "incoming" | "files"): string => `${folder}/${randomUUID()}`;

/** The record of an upload about to be sent; its object's key is random. */
async function recordWaiting(
  db: Database,
  uploader: Uploader,
  upload: UploadRequest,
  at: Date,
): Promise<{ readonly fileId: string; readonly key: string }> {
  const key = newKey("incoming");
  const [row] = await db
    .insert(files)
    .values({
      kind: upload.kind,
      state: "waiting",
      uploadedBy: uploader.userId,
      declaredType: upload.contentType,
      declaredBytes: upload.bytes,
      incomingKey: key,
      createdAt: at,
    })
    .returning({ id: files.id });
  if (row === undefined) throw new Error("The file was not recorded.");
  return { fileId: row.id, key };
}

/** A signed address for the browser to upload one file of a kind this person may upload. */
export async function requestUpload(
  db: Database,
  storage: FileStorage,
  input: { readonly uploader: Uploader; readonly request: unknown; readonly at: Date },
): Promise<RequestUploadResult> {
  const parsed = uploadRequestSchema.safeParse(input.request);
  if (!parsed.success) return { ok: false, reason: "invalid" };
  const upload = parsed.data;
  if (UPLOADED_BY[upload.kind] !== input.uploader.role) return { ok: false, reason: "not_allowed" };
  const waiting = await recordWaiting(db, input.uploader, upload, input.at);
  const url = await storage.signUpload(waiting.key, {
    contentType: upload.contentType,
    bytes: upload.bytes,
    expiresInSeconds: UPLOAD_SECONDS,
  });
  return {
    ok: true,
    fileId: waiting.fileId,
    address: {
      url,
      method: "PUT",
      contentType: upload.contentType,
      expiresAt: after(input.at, UPLOAD_SECONDS),
    },
  };
}

/** Keeps checked content under a new random key and records the file as stored. */
async function keep(
  db: Database,
  storage: FileStorage,
  row: Row,
  content: Extract<CheckedContent, { ok: true }>,
  at: Date,
): Promise<StoreResult> {
  const storedKey = newKey("files");
  await storage.put(storedKey, content.bytes, contentTypeOf(content.format));
  const [stored] = await db
    .update(files)
    .set({
      state: "stored",
      format: content.format,
      bytes: content.bytes.byteLength,
      storedKey,
      digest: contentDigest(content.bytes),
      storedAt: at,
      incomingKey: null,
      declaredType: null,
      declaredBytes: null,
    })
    .where(and(eq(files.id, row.id), eq(files.state, "waiting")))
    .returning();
  const facts = stored === undefined ? null : (storedOf(stored)?.facts ?? null);
  if (facts === null) {
    await storage.remove([storedKey]);
    return { ok: false, reason: "not_found" };
  }
  return { ok: true, file: facts };
}

/** Forgets a refused file and its upload. */
async function refuse(
  db: Database,
  storage: FileStorage,
  row: Row,
  reason: StoreRefusal,
): Promise<StoreResult> {
  if (row.incomingKey !== null) await storage.remove([row.incomingKey]);
  await db.delete(files).where(eq(files.id, row.id));
  return { ok: false, reason };
}

/** The upload has arrived: its real content is checked and kept, or it is refused and removed. */
export async function finishUpload(
  db: Database,
  storage: FileStorage,
  input: { readonly uploader: Uploader; readonly fileId: string; readonly at: Date },
): Promise<StoreResult> {
  const row = await rowById(db, input.fileId);
  if (
    row?.state !== "waiting" ||
    row.uploadedBy !== input.uploader.userId ||
    row.incomingKey === null
  )
    return { ok: false, reason: "not_found" };
  const kind = kindSchema.parse(row.kind);
  const read = await storage.read(row.incomingKey, FILE_RULES[kind].maxBytes);
  if (!read.found) return { ok: false, reason: "not_uploaded" };
  if (read.tooLarge) return refuse(db, storage, row, "too_large");
  const content = await checkContent(kind, read.bytes);
  if (!content.ok) return refuse(db, storage, row, content.reason);
  const kept = await keep(db, storage, row, content, input.at);
  if (kept.ok) await storage.remove([row.incomingKey]);
  return kept;
}

/**
 * Stores a file the server is reading itself (a Test import, ticket 17): checked like an upload,
 * stopped at once when it passes the kind's limit, kept under a random name.
 */
export async function storeStream(
  db: Database,
  storage: FileStorage,
  input: {
    readonly uploader: Uploader;
    readonly kind: FileKind;
    readonly stream: AsyncIterable<Uint8Array>;
    readonly at: Date;
  },
): Promise<StoreResult> {
  if (UPLOADED_BY[input.kind] !== input.uploader.role) return { ok: false, reason: "not_allowed" };
  const bytes = await collect(input.stream, FILE_RULES[input.kind].maxBytes);
  if (bytes === null) return { ok: false, reason: "too_large" };
  const content = await checkContent(input.kind, bytes);
  if (!content.ok) return content;
  const storedKey = newKey("files");
  await storage.put(storedKey, content.bytes, contentTypeOf(content.format));
  const [row] = await db
    .insert(files)
    .values({
      kind: input.kind,
      state: "stored",
      uploadedBy: input.uploader.userId,
      format: content.format,
      bytes: content.bytes.byteLength,
      storedKey,
      digest: contentDigest(content.bytes),
      createdAt: input.at,
      storedAt: input.at,
    })
    .returning();
  const facts = row === undefined ? null : (storedOf(row)?.facts ?? null);
  if (facts === null) throw new Error("The file was not recorded.");
  return { ok: true, file: facts };
}
