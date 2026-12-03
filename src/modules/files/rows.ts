import { eq } from "drizzle-orm";
import { z } from "zod";

import type { Executor } from "@/lib/db";
import {
  contentTypeOf,
  FILE_FORMATS,
  FILE_KINDS,
  type FileFormat,
  type FileKind,
} from "@/lib/forms/files";

import { files } from "./tables";

/** A file's record as the module's other parts read it. */

export type Uploader = { readonly userId: string; readonly role: "student" | "admin" };

/** What other modules know of a kept file. */
export type FileFacts = {
  readonly id: string;
  readonly kind: FileKind;
  readonly format: FileFormat;
  readonly contentType: string;
  readonly bytes: number;
  readonly uploadedBy: string;
  readonly attached: boolean;
  readonly storedAt: Date;
};

export type Row = typeof files.$inferSelect;

export const idSchema = z.uuid();
export const kindSchema = z.enum(FILE_KINDS);
const formatSchema = z.enum(FILE_FORMATS);

export const after = (at: Date, seconds: number): Date => new Date(at.getTime() + seconds * 1000);

/** A kept file and its object's key; null for a file still waiting for its check. */
export function storedOf(row: Row): { readonly facts: FileFacts; readonly key: string } | null {
  const format = formatSchema.safeParse(row.format);
  const kind = kindSchema.safeParse(row.kind);
  if (row.bytes === null || row.storedAt === null || row.storedKey === null) return null;
  if (row.state !== "stored" || !format.success || !kind.success) return null;
  const facts = {
    id: row.id,
    kind: kind.data,
    format: format.data,
    contentType: contentTypeOf(format.data),
    bytes: row.bytes,
    uploadedBy: row.uploadedBy,
    attached: row.attachedAt !== null,
    storedAt: row.storedAt,
  };
  return { facts, key: row.storedKey };
}

/** The record for an id; null for an unknown or malformed one. */
export async function rowById(db: Executor, fileId: string): Promise<Row | null> {
  if (!idSchema.safeParse(fileId).success) return null;
  const [row] = await db.select().from(files).where(eq(files.id, fileId));
  return row ?? null;
}
