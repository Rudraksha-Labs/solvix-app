import { createHash } from "node:crypto";

import { and, eq, inArray, isNotNull } from "drizzle-orm";

import type { Executor } from "@/lib/db";

import { files } from "./tables";

/**
 * A file's content digest (ticket 03; spec "No repeats"): the SHA-256 of its bytes, kept when
 * the file is stored. Files keep random names, so the digest is how one recording kept twice is
 * known. Files stored before the digest was kept have none and match nothing.
 */

export function contentDigest(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

/** The digest of each of these stored files that has one. */
export async function fileDigests(
  db: Executor,
  fileIds: readonly string[],
): Promise<ReadonlyMap<string, string>> {
  if (fileIds.length === 0) return new Map();
  const rows = await db
    .select({ id: files.id, digest: files.digest })
    .from(files)
    .where(and(inArray(files.id, [...fileIds]), eq(files.state, "stored")));
  return new Map(rows.flatMap((row) => (row.digest === null ? [] : [[row.id, row.digest]])));
}

/** Every stored file with this content. */
export async function filesWithDigest(db: Executor, digest: string): Promise<readonly string[]> {
  const rows = await db
    .select({ id: files.id })
    .from(files)
    .where(and(eq(files.digest, digest), eq(files.state, "stored"), isNotNull(files.storedKey)));
  return rows.map((row) => row.id);
}
