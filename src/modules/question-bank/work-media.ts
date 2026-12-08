import { eq, sql } from "drizzle-orm";
import { z } from "zod";

import type { Database, Executor } from "@/lib/db";
import { importKindOf, importLimitOf } from "@/lib/forms/test-import";
import { mediaNameProblem } from "@/lib/test-format";
import { attachFile, readAddress, type FileStorage, type Uploader } from "@/modules/files";

import { lockedTest } from "./changes";
import { fileProblems } from "./check-folder";
import { readUpTo } from "./media";
import { latestVersions } from "./reads";
import { keepMedia } from "./save";
import { testMedia, tests, testWorkMedia } from "./tables";
import { workFiles } from "./work-rows";

/**
 * Pictures and recordings uploaded from the entry form (stories 219, 221 and 222; ticket 10): a
 * Writing task's or a diagram's picture (PNG, JPG or WebP, at most 2 MB) or a Listening part's
 * audio file (MP3 or M4A, at most 50 MB), checked by content exactly as an import checks them,
 * kept privately under a random name and named as the form names it. A short-lived address lets the Admin see or play each.
 */

export type WorkFileInput = {
  readonly admin: Uploader;
  readonly testId: string;
  /** The name the form gives it, which the Test's content then uses. */
  readonly name: string;
  readonly stream: AsyncIterable<Uint8Array>;
  readonly at: Date;
};

export type WorkFileResult =
  | { readonly ok: true; readonly name: string }
  | { readonly ok: false; readonly reason: "not_found" }
  | { readonly ok: false; readonly reason: "refused"; readonly problems: readonly string[] };

/**
 * The kinds of file each Module's form takes: pictures for Writing tasks and for diagrams in
 * Reading and Listening (ticket 10), recordings for Listening.
 */
const KINDS_FOR: Readonly<Record<string, readonly ("image" | "audio")[]>> = {
  writing: ["image"],
  reading: ["image"],
  listening: ["audio", "image"],
};

const CHOOSE: Readonly<Record<"image" | "audio", string>> = {
  image: "a PNG, JPG or WebP picture",
  audio: "an MP3 or M4A recording",
};

async function moduleOf(db: Executor, testId: string): Promise<string | null> {
  if (!z.uuid().safeParse(testId).success) return null;
  const [row] = await db.select({ module: tests.module }).from(tests).where(eq(tests.id, testId));
  return row?.module ?? null;
}

/** Why this name cannot be taken for this Test's form; null when it can. */
function nameProblem(testModule: string, name: string): string | null {
  const kinds = KINDS_FOR[testModule];
  if (kinds === undefined) return "This Test takes no pictures or recordings from the form.";
  const kind = kinds.find((item) => item === importKindOf(name));
  if (kind === undefined) return `Choose ${kinds.map((item) => CHOOSE[item]).join(" or ")}.`;
  return mediaNameProblem(name, kind, "The file");
}

/** The kind of file this name is for this Test's form, or why it cannot be taken. */
async function acceptedKind(
  db: Executor,
  input: WorkFileInput,
): Promise<"image" | "audio" | "not_found" | string[]> {
  const testModule = await moduleOf(db, input.testId);
  if (testModule === null) return "not_found";
  const refused = nameProblem(testModule, input.name);
  const kind = importKindOf(input.name);
  if (refused === null && (kind === "image" || kind === "audio")) return kind;
  return [refused ?? "This file is not accepted."];
}

/** Keeps a file from the form under its name, in place of any earlier one of that name. */
export async function addWorkFile(
  db: Database,
  storage: FileStorage,
  input: WorkFileInput,
): Promise<WorkFileResult> {
  const kind = await acceptedKind(db, input);
  if (kind === "not_found") return { ok: false, reason: "not_found" };
  if (Array.isArray(kind)) return { ok: false, reason: "refused", problems: kind };
  const read = await readUpTo(input.stream, importLimitOf(kind));
  const problems = fileProblems(input.name, { ok: true, ...read });
  if (problems.length > 0) return { ok: false, reason: "refused", problems };
  const keeping = { db, storage, admin: input.admin, at: input.at };
  const kept = await keepMedia(keeping, { name: input.name, kind, bytes: read.bytes });
  if (!kept.ok) return { ok: false, reason: "refused", problems: [kept.problem] };
  await linkWorkFiles(db, input, kept.media);
  return { ok: true, name: input.name };
}

async function linkWorkFiles(
  db: Database,
  input: WorkFileInput,
  media: readonly { readonly name: string; readonly kind: string; readonly fileId: string }[],
): Promise<void> {
  await db.transaction(async (tx) => {
    if ((await lockedTest(tx, input.testId)) === null) throw new Error("The Test is gone.");
    for (const file of media) {
      await tx
        .insert(testWorkMedia)
        .values({ testId: input.testId, ...file, addedAt: input.at })
        .onConflictDoUpdate({
          target: [testWorkMedia.testId, testWorkMedia.name],
          set: { fileId: sql`excluded.file_id`, addedAt: input.at },
        });
      await attachFile(tx, file.fileId, input.at);
    }
  });
}

export type WorkAddress = { readonly name: string; readonly url: string };

/** The kept files of the Test's newest version, by name. */
async function versionFilesByName(db: Executor, testId: string): Promise<Map<string, string>> {
  const latest = (await latestVersions(db, [testId])).get(testId);
  if (latest === undefined) return new Map();
  const rows = await db
    .select({ name: testMedia.name, fileId: testMedia.fileId })
    .from(testMedia)
    .where(eq(testMedia.versionId, latest.versionId));
  return new Map(rows.map((row) => [row.name, row.fileId]));
}

/**
 * A short-lived address for each picture and recording the form can show (for Admins only: the
 * caller is behind the admin guard): those uploaded from the form, then the newest version's.
 */
export async function workAddresses(
  db: Executor,
  storage: FileStorage,
  input: { readonly testId: string; readonly at: Date },
): Promise<readonly WorkAddress[]> {
  if (!z.uuid().safeParse(input.testId).success) return [];
  const byName = await versionFilesByName(db, input.testId);
  (await workFiles(db, input.testId)).forEach((file) => byName.set(file.name, file.fileId));
  const signed = await Promise.all(
    [...byName].map(async ([name, fileId]) => {
      const address = await readAddress(db, storage, { fileId, at: input.at, mayRead: () => true });
      return address === null ? [] : [{ name, url: address.url }];
    }),
  );
  return signed.flat().sort((first, second) => first.name.localeCompare(second.name));
}
