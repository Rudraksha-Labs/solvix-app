import { and, eq, inArray, or } from "drizzle-orm";

import type { Executor } from "@/lib/db";
import { partStretches, YOUTUBE_PLACEHOLDER, type TestFile } from "@/lib/test-format";

import { recordingChecks, testMedia } from "./tables";

/**
 * Whether each part of a Listening Test has a recording that plays (stories 209, 220, 226 and
 * 233; ADR 0005). An audio file plays once it is kept (it passed its playable check), until the
 * daily check finds it gone from the store; a YouTube video plays once a check said so. A video
 * never checked cannot be published; a recording found broken stops new Attempts too.
 */

export type RecordingState = "plays" | "broken" | "unchecked" | "missing";

export type PartRecording = {
  /** The part's number, from 1. */
  readonly part: number;
  readonly source: "audio" | "youtube";
  /** The audio file's name, or the YouTube video id. */
  readonly ref: string;
  readonly state: RecordingState;
  /** The kept audio file, when there is one. */
  readonly fileId: string | null;
  readonly seconds: number | null;
  readonly listed: "unlisted" | "public" | null;
  readonly problem: string | null;
};

export type CheckRow = typeof recordingChecks.$inferSelect;

const SOURCES = ["audio", "youtube"] as const;

type CheckKey = { readonly source: "audio" | "youtube"; readonly ref: string };

/** The checks' lookup key. */
export const checkKey = (source: "audio" | "youtube", ref: string): string => `${source}:${ref}`;

export const AUDIO_GONE = "the audio file is no longer in storage: add it again";
export const NOT_CHECKED = "the YouTube video has not been checked yet";

/** Where a recording problem is: a Listening Test has one recording (decision 204). */
const RECORDING_PLACE = "The recording";

type Facts = Pick<PartRecording, "state" | "seconds" | "listed" | "problem">;

const listedOf = (value: string | null): PartRecording["listed"] =>
  value === "unlisted" || value === "public" ? value : null;

function factsOf(check: CheckRow | undefined, fallback: RecordingState): Facts {
  if (check === undefined) return { state: fallback, seconds: null, listed: null, problem: null };
  return {
    state: check.state === "broken" ? "broken" : "plays",
    seconds: check.seconds,
    listed: listedOf(check.listed),
    problem: check.problem,
  };
}

function audioPart(
  name: string,
  files: ReadonlyMap<string, string>,
  checks: ReadonlyMap<string, CheckRow>,
): Omit<PartRecording, "part"> {
  const fileId = files.get(name) ?? null;
  const facts =
    fileId === null
      ? factsOf(undefined, "missing")
      : factsOf(checks.get(checkKey("audio", fileId)), "plays");
  return { source: "audio", ref: name, fileId, ...facts };
}

function youtubePart(
  videoId: string,
  checks: ReadonlyMap<string, CheckRow>,
): Omit<PartRecording, "part"> {
  const facts =
    videoId === YOUTUBE_PLACEHOLDER
      ? factsOf(undefined, "missing")
      : factsOf(checks.get(checkKey("youtube", videoId)), "unchecked");
  return { source: "youtube", ref: videoId, fileId: null, ...facts };
}

function clock(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const rest = String(seconds % 60).padStart(2, "0");
  return minutes < 60
    ? `${String(minutes)}:${rest}`
    : `${String(Math.floor(minutes / 60))}:${String(minutes % 60).padStart(2, "0")}:${rest}`;
}

/**
 * A recording that plays but is shorter than a part's `to` (spec story 31) cannot play that part
 * to its end: it is broken, naming every such part. Nothing is said while its length is not known.
 */
function pastTheEnd(
  test: TestFile & { readonly module: "listening" },
  found: Omit<PartRecording, "part">,
): Omit<PartRecording, "part"> {
  const length = found.seconds;
  if (found.state !== "plays" || length === null) return found;
  const past = partStretches(test.listening).flatMap((stretch, index) =>
    stretch.to > length ? [`part ${String(index + 1)} ends at ${clock(stretch.to)}`] : [],
  );
  if (past.length === 0) return found;
  const problem = `${past.join(" and ")}, after the recording's end (${clock(length)})`;
  return { ...found, state: "broken", problem };
}

/** The Listening Test's one recording (decision 204), as one entry; none for any other Module. */
export function partRecordings(
  test: TestFile,
  files: ReadonlyMap<string, string>,
  checks: ReadonlyMap<string, CheckRow>,
): readonly PartRecording[] {
  if (test.module !== "listening") return [];
  const { recording } = test.listening;
  const found =
    recording.audio === undefined
      ? youtubePart(recording.youtube ?? YOUTUBE_PLACEHOLDER, checks)
      : audioPart(recording.audio, files, checks);
  return [{ part: 1, ...pastTheEnd(test, found) }];
}

/**
 * Why the recordings stop the Test: when publishing, a video found broken or never checked; when
 * a Student starts, only a video found broken. A missing or gone audio file is already named
 * among the missing files.
 */
export function recordingProblems(
  parts: readonly PartRecording[],
  when: "publish" | "take",
): readonly string[] {
  return parts.flatMap((part) => {
    if (part.source !== "youtube") return [];
    if (part.state === "broken") return [`${RECORDING_PLACE}: ${part.problem ?? ""}`];
    if (part.state === "unchecked" && when === "publish")
      return [`${RECORDING_PLACE}: ${NOT_CHECKED}`];
    return [];
  });
}

/** Each part that cannot be played, with why: for the daily email and the Overview. */
export function brokenLines(parts: readonly PartRecording[]): readonly string[] {
  return parts
    .filter((part) => part.state === "broken")
    .map((part) => `${RECORDING_PLACE}: ${part.problem ?? ""}`);
}

/** One word for the whole Test, as the Question Bank list shows it; null for no recordings. */
export function recordingSummary(parts: readonly PartRecording[]): RecordingState | null {
  if (parts.length === 0) return null;
  const order: readonly RecordingState[] = ["broken", "missing", "unchecked"];
  return order.find((state) => parts.some((part) => part.state === state)) ?? "plays";
}

/** The kept files of each version by name, broken or not. */
export async function versionFiles(
  db: Executor,
  versionIds: readonly string[],
): Promise<Map<string, Map<string, string>>> {
  const files = new Map<string, Map<string, string>>();
  if (versionIds.length === 0) return files;
  const rows = await db
    .select({ versionId: testMedia.versionId, name: testMedia.name, fileId: testMedia.fileId })
    .from(testMedia)
    .where(inArray(testMedia.versionId, [...versionIds]));
  rows.forEach((row) =>
    files.set(
      row.versionId,
      (files.get(row.versionId) ?? new Map<string, string>()).set(row.name, row.fileId),
    ),
  );
  return files;
}

/** The last checks of these recordings. */
export async function checksOf(
  db: Executor,
  keys: readonly CheckKey[],
): Promise<Map<string, CheckRow>> {
  const conditions = SOURCES.flatMap((source) => {
    const refs = keys.filter((key) => key.source === source).map((key) => key.ref);
    return refs.length === 0
      ? []
      : [and(eq(recordingChecks.source, source), inArray(recordingChecks.ref, refs))];
  });
  if (conditions.length === 0) return new Map();
  const rows = await db
    .select()
    .from(recordingChecks)
    .where(or(...conditions));
  return new Map(rows.map((row) => [`${row.source}:${row.ref}`, row]));
}

type Versioned = { readonly versionId: string; readonly test: TestFile };

/** The check a part's recording is looked up by; none for a file not kept yet. */
function keyOfPart(part: PartRecording): readonly CheckKey[] {
  if (part.source === "youtube") return [{ source: "youtube", ref: part.ref }];
  return part.fileId === null ? [] : [{ source: "audio", ref: part.fileId }];
}

function keysOf(
  versions: readonly Versioned[],
  files: ReadonlyMap<string, ReadonlyMap<string, string>>,
): readonly CheckKey[] {
  return versions.flatMap((version) =>
    partRecordings(
      version.test,
      files.get(version.versionId) ?? new Map<string, string>(),
      new Map<string, CheckRow>(),
    ).flatMap(keyOfPart),
  );
}

/** Each version's part recordings, read in two queries. */
export async function recordingsOf(
  db: Executor,
  versions: readonly Versioned[],
): Promise<Map<string, readonly PartRecording[]>> {
  const listening = versions.filter((version) => version.test.module === "listening");
  const files = await versionFiles(
    db,
    listening.map((version) => version.versionId),
  );
  const checks = await checksOf(db, keysOf(listening, files));
  return new Map(
    versions.map((version) => [
      version.versionId,
      partRecordings(
        version.test,
        files.get(version.versionId) ?? new Map<string, string>(),
        checks,
      ),
    ]),
  );
}
