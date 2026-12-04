import { and, eq, inArray } from "drizzle-orm";

import type { Executor } from "@/lib/db";
import { testFileSchema, YOUTUBE_PLACEHOLDER, type TestFile } from "@/lib/test-format";
import { fileStillKept, type FileStorage } from "@/modules/files";

import { latestVersions } from "./reads";
import { AUDIO_GONE, recordingsOf, versionFiles, type PartRecording } from "./recordings";
import { recordingChecks, tests, testVersions } from "./tables";
import type { VideoCheck, VideoFacts } from "./video-check";

/**
 * Checking Listening recordings (stories 220 and 233): a YouTube video asked of YouTube, an audio
 * file looked for in the store. Only a clear answer is written; an unreachable YouTube or store
 * leaves what was last known.
 */

export type CheckDeps = {
  readonly db: Executor;
  readonly storage: FileStorage;
  readonly checkVideo: VideoCheck;
  readonly at: Date;
};

type Fact =
  | { readonly state: "plays"; readonly seconds: number | null; readonly listed: string | null }
  | { readonly state: "broken"; readonly problem: string };

async function write(
  db: Executor,
  key: { readonly source: "audio" | "youtube"; readonly ref: string },
  fact: Fact,
  at: Date,
): Promise<void> {
  const values =
    fact.state === "plays"
      ? { state: "plays", seconds: fact.seconds, listed: fact.listed, problem: null }
      : { state: "broken", seconds: null, listed: null, problem: fact.problem };
  await db
    .insert(recordingChecks)
    .values({ ...key, ...values, checkedAt: at })
    .onConflictDoUpdate({
      target: [recordingChecks.source, recordingChecks.ref],
      set: { ...values, checkedAt: at },
    });
}

/** Asks YouTube about each video once and writes each clear answer. */
export async function checkVideos(
  deps: Pick<CheckDeps, "db" | "checkVideo" | "at">,
  videoIds: readonly string[],
): Promise<void> {
  const unique = [...new Set(videoIds)].filter((id) => id !== YOUTUBE_PLACEHOLDER);
  for (const videoId of unique) {
    const facts: VideoFacts = await deps.checkVideo(videoId);
    if (facts.state !== "unknown")
      await write(deps.db, { source: "youtube", ref: videoId }, facts, deps.at);
  }
}

/**
 * "Check the link" in the form (story 220): asks YouTube about one video now and writes a clear
 * answer; answers what YouTube said, or "unknown" when it could not be asked.
 */
export async function checkOneVideo(
  deps: Pick<CheckDeps, "db" | "checkVideo" | "at">,
  videoId: string,
): Promise<VideoFacts> {
  const facts = await deps.checkVideo(videoId);
  if (facts.state !== "unknown")
    await write(deps.db, { source: "youtube", ref: videoId }, facts, deps.at);
  return facts;
}

/** Looks for each kept audio file in the store and writes each clear answer. */
async function checkAudio(
  deps: Pick<CheckDeps, "db" | "storage" | "at">,
  fileIds: readonly string[],
): Promise<void> {
  for (const fileId of new Set(fileIds)) {
    const kept = await fileStillKept(deps.db, deps.storage, fileId);
    if (kept === null) continue;
    const fact: Fact = kept
      ? { state: "plays", seconds: null, listed: null }
      : { state: "broken", problem: AUDIO_GONE };
    await write(deps.db, { source: "audio", ref: fileId }, fact, deps.at);
  }
}

/** Every YouTube video id the Test's recordings give. */
export function videoIdsOf(test: TestFile): readonly string[] {
  if (test.module !== "listening") return [];
  return test.listening.parts.flatMap((part) =>
    part.recording.youtube === undefined ? [] : [part.recording.youtube],
  );
}

type Versioned = { readonly versionId: string; readonly test: TestFile };

export type PublishedVersion = Versioned & {
  readonly testId: string;
  readonly title: string;
  readonly number: number;
};

/** Checks every recording these versions use. */
export async function checkVersions(
  deps: CheckDeps,
  versions: readonly Versioned[],
): Promise<void> {
  await checkVideos(
    deps,
    versions.flatMap((version) => videoIdsOf(version.test)),
  );
  const files = await versionFiles(
    deps.db,
    versions.map((version) => version.versionId),
  );
  const audioNames = (version: Versioned): readonly string[] =>
    version.test.module === "listening"
      ? version.test.listening.parts.flatMap((part) => part.recording.audio ?? [])
      : [];
  const fileIds = versions.flatMap((version) =>
    audioNames(version).flatMap((name) => files.get(version.versionId)?.get(name) ?? []),
  );
  await checkAudio(deps, fileIds);
}

/**
 * Checks the recordings of a Test's newest version now (an Admin's "Check the recordings again");
 * null for an unknown Test.
 */
export async function checkTestRecordings(
  deps: CheckDeps,
  testId: string,
): Promise<readonly PartRecording[] | null> {
  const newest = (await latestVersions(deps.db, [testId])).get(testId);
  if (newest === undefined) return null;
  await checkVersions(deps, [newest]);
  return (await recordingsOf(deps.db, [newest])).get(newest.versionId) ?? [];
}

/** Every version of every published Listening Test: what a Student may be taking. */
export async function publishedListeningVersions(
  db: Executor,
): Promise<readonly PublishedVersion[]> {
  const published = await db
    .select({ id: tests.id, title: tests.title })
    .from(tests)
    .where(and(eq(tests.state, "published"), eq(tests.module, "listening")));
  if (published.length === 0) return [];
  const titles = new Map(published.map((row) => [row.id, row.title]));
  const rows = await db
    .select({
      versionId: testVersions.id,
      testId: testVersions.testId,
      number: testVersions.number,
      content: testVersions.content,
    })
    .from(testVersions)
    .where(inArray(testVersions.testId, [...titles.keys()]));
  return rows.map((row) => ({
    versionId: row.versionId,
    testId: row.testId,
    number: row.number,
    title: titles.get(row.testId) ?? "",
    test: testFileSchema.parse(row.content),
  }));
}
