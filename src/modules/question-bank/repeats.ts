import { and, desc, eq, inArray, sql } from "drizzle-orm";

import type { Executor } from "@/lib/db";
import {
  partStretches,
  testFileSchema,
  YOUTUBE_PLACEHOLDER,
  type PartStretch,
  type TestFile,
  type TestKind,
} from "@/lib/test-format";
import { contentDigest, fileDigests, filesWithDigest } from "@/modules/files";

import { testMedia, tests, testVersions, testWorkMedia } from "./tables";

/**
 * No repeats (decision 204; spec "No repeats"): a Student never hears one recording in two Tests.
 * A recording is a YouTube video, known by its id, or an audio file, known by its content (its
 * digest: files keep random names). It is used by Express Mocks or by Module Mocks, never both,
 * and two Express Mocks never use overlapping times of it. Checked against every other Test in
 * the Question Bank, Drafts included, by each Test's newest version.
 */

type Recording = { readonly kind: "video" | "audio"; readonly key: string };

type Use = {
  readonly testId: string;
  readonly title: string;
  readonly kind: TestKind;
  readonly stretches: readonly PartStretch[];
};

/** What is being checked: a Test already kept, or a folder being imported with its files. */
export type RepeatSubject =
  | { readonly testId: string }
  | { readonly media: readonly { readonly name: string; readonly bytes: Uint8Array }[] };

const KIND_WORDS: Readonly<Record<TestKind, string>> = {
  express: "an Express Mock",
  module: "a Module Mock",
};

const NOUN: Readonly<Record<Recording["kind"], string>> = {
  video: "video",
  audio: "audio file",
};

/** The audio file a kept Test names: uploaded in the form, else kept with its newest version. */
async function keptAudio(db: Executor, testId: string, name: string): Promise<string | null> {
  const [uploaded] = await db
    .select({ fileId: testWorkMedia.fileId })
    .from(testWorkMedia)
    .where(and(eq(testWorkMedia.testId, testId), eq(testWorkMedia.name, name)));
  if (uploaded !== undefined) return uploaded.fileId;
  const [kept] = await db
    .select({ fileId: testMedia.fileId })
    .from(testMedia)
    .innerJoin(testVersions, eq(testVersions.id, testMedia.versionId))
    .where(and(eq(testVersions.testId, testId), eq(testMedia.name, name)))
    .orderBy(desc(testVersions.number))
    .limit(1);
  return kept?.fileId ?? null;
}

/** The audio file's digest, from the folder's bytes or the kept file; null when it has none. */
async function audioDigest(
  db: Executor,
  name: string,
  subject: RepeatSubject,
): Promise<string | null> {
  if ("media" in subject) {
    const bytes = subject.media.find((item) => item.name === name)?.bytes;
    return bytes === undefined ? null : contentDigest(bytes);
  }
  const fileId = await keptAudio(db, subject.testId, name);
  return fileId === null ? null : ((await fileDigests(db, [fileId])).get(fileId) ?? null);
}

/** The recording a Listening Test plays; null for anything else, a placeholder or no file. */
async function recordingOf(
  db: Executor,
  test: TestFile | undefined,
  subject: RepeatSubject,
): Promise<Recording | null> {
  if (test?.module !== "listening") return null;
  const { youtube, audio } = test.listening.recording;
  if (youtube !== undefined)
    return youtube === YOUTUBE_PLACEHOLDER ? null : { kind: "video", key: youtube };
  if (audio === undefined) return null;
  const digest = await audioDigest(db, audio, subject);
  return digest === null ? null : { kind: "audio", key: digest };
}

/** Each Test's newest version: picked first, so an older version never counts. */
function newestVersions(db: Executor) {
  return db
    .selectDistinctOn([testVersions.testId], {
      id: testVersions.id,
      testId: testVersions.testId,
      content: testVersions.content,
    })
    .from(testVersions)
    .orderBy(testVersions.testId, desc(testVersions.number))
    .as("newest");
}

type UseRow = { readonly testId: string; readonly title: string; readonly content: unknown };

async function videoRows(db: Executor, videoId: string): Promise<readonly UseRow[]> {
  const newest = newestVersions(db);
  return db
    .select({ testId: newest.testId, title: tests.title, content: newest.content })
    .from(newest)
    .innerJoin(tests, eq(tests.id, newest.testId))
    .where(sql`${newest.content} -> 'listening' -> 'recording' ->> 'youtube' = ${videoId}`);
}

/** Tests whose newest version names an audio file of this content, kept or uploaded. */
async function audioRows(db: Executor, digest: string): Promise<readonly UseRow[]> {
  const fileIds = [...(await filesWithDigest(db, digest))];
  if (fileIds.length === 0) return [];
  const newest = newestVersions(db);
  const name = sql`${newest.content} -> 'listening' -> 'recording' ->> 'audio'`;
  const fields = { testId: newest.testId, title: tests.title, content: newest.content };
  const rows = await Promise.all([
    db
      .select(fields)
      .from(newest)
      .innerJoin(tests, eq(tests.id, newest.testId))
      .innerJoin(testMedia, and(eq(testMedia.versionId, newest.id), eq(testMedia.name, name)))
      .where(inArray(testMedia.fileId, fileIds)),
    db
      .select(fields)
      .from(newest)
      .innerJoin(tests, eq(tests.id, newest.testId))
      .innerJoin(
        testWorkMedia,
        and(eq(testWorkMedia.testId, newest.testId), eq(testWorkMedia.name, name)),
      )
      .where(inArray(testWorkMedia.fileId, fileIds)),
  ]);
  return rows.flat();
}

/** Every other Test whose newest version plays this recording, each once. */
async function usesOf(
  db: Executor,
  recording: Recording,
  except: ReadonlySet<string>,
): Promise<readonly Use[]> {
  const rows =
    recording.kind === "video"
      ? await videoRows(db, recording.key)
      : await audioRows(db, recording.key);
  const uses = new Map<string, Use>();
  for (const row of rows) {
    const parsed = testFileSchema.safeParse(row.content);
    if (except.has(row.testId) || !parsed.success || parsed.data.module !== "listening") continue;
    const stretches = partStretches(parsed.data.listening);
    uses.set(row.testId, {
      testId: row.testId,
      title: row.title,
      kind: parsed.data.kind,
      stretches,
    });
  }
  return [...uses.values()];
}

const overlaps = (one: PartStretch, other: PartStretch): boolean =>
  one.from < other.to && other.from < one.to;

/** Why this Test repeats another's recording, naming the other Test. */
function repeatWords(test: TestFile, uses: readonly Use[], noun: string): readonly string[] {
  if (test.module !== "listening") return [];
  const kindWords = uses
    .filter((use) => use.kind !== test.kind)
    .map(
      (use) =>
        `The recording: this ${noun} is already used by ${KIND_WORDS[use.kind]}, "${use.title}"; a recording is used by Express Mocks or Module Mocks, never both`,
    );
  if (test.kind !== "express") return kindWords;
  const express = uses.filter((use) => use.kind === "express");
  const timeWords = partStretches(test.listening).flatMap((stretch, index) =>
    express
      .filter((use) => use.stretches.some((other) => overlaps(stretch, other)))
      .map(
        (use) =>
          `Part ${String(index + 1)}: its times overlap "${use.title}", which uses the same ${noun}`,
      ),
  );
  return [...kindWords, ...timeWords];
}

/**
 * Why these Tests (one Test, or the Express Mocks of one file, all on one recording) would repeat
 * a recording already in the Question Bank; none when they would not. A kept Test is never
 * compared with itself.
 */
export async function repeatProblems(
  db: Executor,
  made: readonly TestFile[],
  subject: RepeatSubject,
): Promise<readonly string[]> {
  const recording = await recordingOf(db, made[0], subject);
  if (recording === null) return [];
  const except = new Set("testId" in subject ? [subject.testId] : []);
  const uses = await usesOf(db, recording, except);
  return [...new Set(made.flatMap((test) => repeatWords(test, uses, NOUN[recording.kind])))];
}
