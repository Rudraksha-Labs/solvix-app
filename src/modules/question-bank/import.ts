import type { Database } from "@/lib/db";
import { IMPORT_LIMITS } from "@/lib/forms/test-import";
import { expressTests, notesOn, publishProblems, type TestFile } from "@/lib/test-format";
import { listZip } from "@/lib/zip/server";
import type { FileStorage, Uploader } from "@/modules/files";

import { checkFolder } from "./check-folder";
import { sortIntoFolders, type Folder } from "./folders";
import {
  countsOf,
  refusedTest,
  strayFolder,
  wholeRefusalWords,
  type ImportedTest,
  type ImportReport,
} from "./report";
import { checkVideos, videoIdsOf } from "./checks";
import { checksOf, partRecordings, recordingProblems } from "./recordings";
import { repeatProblems } from "./repeats";
import { keepAllMedia, saveDraft, type Keeping, type KeptMedia } from "./save";
import { testImports } from "./tables";
import { unpackFolder, unpacksWithinLimit } from "./unpack";
import type { VideoCheck } from "./video-check";

/**
 * Importing Tests (stories 211 to 214; README section 3; decisions 106 to 108): a zip of one Test
 * folder or many, never trusted. The whole zip is refused for its size, its count of files, its
 * unpacked size, an unsafe name or a link, before anything is kept. Then each folder is one Test,
 * checked on its own: a refused Test keeps nothing and never stops the others; an accepted Test
 * arrives as a Draft. Every import is recorded.
 */

export type ImportInput = {
  readonly admin: Uploader;
  readonly zip: Uint8Array;
  /** The name of the file chosen, kept as a label only. */
  readonly sourceName: string;
  readonly at: Date;
  /** Asks YouTube about each video a Listening Test names (story 220). */
  readonly checkVideo: VideoCheck;
};

type Whole =
  | { readonly ok: true; readonly folders: readonly Folder[]; readonly problems: readonly string[] }
  | { readonly ok: false; readonly refusal: string };

async function openZip(zip: Uint8Array): Promise<Whole> {
  if (zip.byteLength > IMPORT_LIMITS.zipBytes)
    return { ok: false, refusal: wholeRefusalWords({ reason: "too_large" }) };
  const listing = listZip(zip, {
    maxFiles: IMPORT_LIMITS.files,
    maxUnpacked: IMPORT_LIMITS.unpackedBytes,
  });
  if (!listing.ok) return { ok: false, refusal: wholeRefusalWords(listing) };
  const sorted = sortIntoFolders(listing.entries);
  if (!(await unpacksWithinLimit(zip, sorted.folders)))
    return { ok: false, refusal: wholeRefusalWords({ reason: "too_large_unpacked" }) };
  return { ok: true, ...sorted };
}

/** Why a just-kept Test cannot be published, its YouTube videos checked first (story 220). */
async function reasonsOf(
  keeping: Keeping & { readonly checkVideo: VideoCheck },
  test: TestFile,
  media: readonly KeptMedia[],
): Promise<readonly string[]> {
  await checkVideos(keeping, videoIdsOf(test));
  const files = new Map(media.map((item) => [item.name, item.fileId]));
  const keys = videoIdsOf(test).map((ref) => ({ source: "youtube" as const, ref }));
  const parts = partRecordings(test, files, await checksOf(keeping.db, keys));
  return [...publishProblems(test, new Set(files.keys())), ...recordingProblems(parts, "publish")];
}

type Kept = { readonly folder: string; readonly media: readonly KeptMedia[] };

/**
 * One Test of a folder saved as a Draft, with why it cannot be published yet. Its notes are its
 * own (an Express Mock split from a file notes only its own questions), then the folder's.
 */
async function savedTest(
  keeping: Keeping & { readonly checkVideo: VideoCheck },
  kept: Kept & { readonly notes: readonly string[] },
  test: TestFile,
): Promise<ImportedTest> {
  const testId = await saveDraft(keeping, test, kept.media);
  const reasons = await reasonsOf(keeping, test, kept.media);
  return {
    folder: kept.folder,
    title: test.title,
    outcome: reasons.length > 0 ? "draft" : "accepted",
    testId,
    module: test.module,
    kind: test.kind,
    problems: [],
    reasons,
    notes: [...notesOn(test), ...kept.notes],
  };
}

/**
 * One folder: checked, its files kept, saved as a Draft; or refused, keeping nothing. A Listening
 * Express file of several parts is saved as one Express Mock for each part (decision 204).
 */
async function importFolder(
  keeping: Keeping & { readonly checkVideo: VideoCheck },
  zip: Uint8Array,
  folder: Folder,
): Promise<readonly ImportedTest[]> {
  if (!folder.entries.has("test.json"))
    return [strayFolder(folder.name, [...folder.entries.keys()])];
  const checked = checkFolder(await unpackFolder(zip, folder));
  if (!checked.ok) return [refusedTest(folder.name, checked.title, checked.problems)];
  const split = expressTests(checked.test);
  if (!split.ok) return [refusedTest(folder.name, checked.test.title, split.problems)];
  const made = split.tests;
  const repeats = await repeatProblems(keeping.db, made, { media: checked.media });
  if (repeats.length > 0) return [refusedTest(folder.name, checked.test.title, repeats)];
  const kept = await keepAllMedia(keeping, checked.media);
  if (!kept.ok) return [refusedTest(folder.name, checked.test.title, [kept.problem])];
  return savedTests(
    keeping,
    { folder: folder.name, media: kept.media, notes: checked.fileNotes },
    made,
  );
}

/** Each Test a folder makes, saved in order. */
async function savedTests(
  keeping: Keeping & { readonly checkVideo: VideoCheck },
  kept: Kept & { readonly notes: readonly string[] },
  made: readonly TestFile[],
): Promise<readonly ImportedTest[]> {
  const saved: ImportedTest[] = [];
  for (const test of made) saved.push(await savedTest(keeping, kept, test));
  return saved;
}

async function record(
  db: Database,
  input: ImportInput,
  report: Omit<ImportReport, "importId">,
): Promise<string> {
  const counts = countsOf(report.tests);
  const [row] = await db
    .insert(testImports)
    .values({
      importedBy: input.admin.userId,
      importedAt: input.at,
      sourceName: input.sourceName.slice(0, 200),
      accepted: counts.accepted,
      drafts: counts.draft,
      refused: counts.refused + (report.refusedWhole === null ? 0 : 1),
      report,
    })
    .returning({ id: testImports.id });
  if (row === undefined) throw new Error("The import was not recorded.");
  return row.id;
}

async function importFolders(
  keeping: Keeping & { readonly checkVideo: VideoCheck },
  zip: Uint8Array,
  folders: readonly Folder[],
): Promise<ImportedTest[]> {
  const tests: ImportedTest[] = [];
  for (const folder of folders) tests.push(...(await importFolder(keeping, zip, folder)));
  return tests;
}

/** Imports every Test in the zip, each on its own, and records the import. */
export async function importTests(
  db: Database,
  storage: FileStorage,
  input: ImportInput,
): Promise<ImportReport> {
  const opened = await openZip(input.zip);
  const report = opened.ok
    ? {
        refusedWhole: null,
        fileProblems: opened.problems,
        tests: await importFolders(
          { db, storage, admin: input.admin, at: input.at, checkVideo: input.checkVideo },
          input.zip,
          opened.folders,
        ),
      }
    : { refusedWhole: opened.refusal, fileProblems: [], tests: [] };
  return { importId: await record(db, input, report), ...report };
}
