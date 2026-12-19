import { endingOf, importKindOf, importLimitOf } from "@/lib/forms/test-import";
import {
  checkTestJson,
  namedMedia,
  readTestJson,
  SAFE_FILE_NAME,
  type MediaKind,
  type TestFile,
} from "@/lib/test-format";

import type { Unpacked } from "./unpack";

/**
 * One Test folder checked as the format's checker checks it (README section 3; `check.py`'s
 * `file_problems`): safe names, sizes, each file's real kind from its first bytes, then its
 * `test.json` against the schema. Every problem is listed at once.
 */

export type MediaToKeep = {
  readonly name: string;
  readonly kind: MediaKind;
  readonly bytes: Uint8Array;
};

export type FolderCheck =
  | {
      readonly ok: true;
      readonly test: TestFile;
      readonly notes: readonly string[];
      /** Notes on the folder's files alone (files the Test does not name). */
      readonly fileNotes: readonly string[];
      readonly media: readonly MediaToKeep[];
    }
  | { readonly ok: false; readonly title: string | null; readonly problems: readonly string[] };

const startsWith = (head: Uint8Array, bytes: ArrayLike<number>, at = 0): boolean =>
  Array.from(bytes).every((byte, index) => head[at + index] === byte);

const ascii = (text: string): Uint8Array => new TextEncoder().encode(text);

/** The first bytes of each kind, at their places (as the checker's `real_type`). */
const SIGNATURES: readonly (readonly [
  string,
  readonly (readonly [number, ArrayLike<number>])[],
])[] = [
  [".png", [[0, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]]]],
  [".jpg", [[0, [0xff, 0xd8, 0xff]]]],
  [
    ".webp",
    [
      [0, ascii("RIFF")],
      [8, ascii("WEBP")],
    ],
  ],
  [".mp3", [[0, ascii("ID3")]]],
];

/** An MP3 without a tag starts with a frame's sync bits. */
const mp3Frame = (head: Uint8Array): boolean =>
  head[0] === 0xff && ((head[1] ?? 0) & 0xe0) === 0xe0;

function looksLikeJson(head: Uint8Array): boolean {
  const text = new TextDecoder("latin1").decode(head).trimStart();
  return text.startsWith("{") || text.startsWith("[");
}

/** The real kind of a file from its first bytes, whatever its name says (as the checker). */
export function realEnding(head: Uint8Array): string | null {
  const signed = SIGNATURES.find(([, parts]) =>
    parts.every(([at, bytes]) => startsWith(head, bytes, at)),
  );
  if (signed !== undefined) return signed[0];
  if (mp3Frame(head)) return ".mp3";
  if (startsWith(head, ascii("ftyp"), 4)) return ".m4a";
  return looksLikeJson(head) ? ".json" : null;
}

function realKindProblem(name: string, bytes: Uint8Array): string | null {
  const ending = endingOf(name);
  const real = realEnding(bytes.subarray(0, 16));
  if (real === ending || (real === ".jpg" && ending === ".jpeg")) return null;
  const says = real === null ? "something else" : real.slice(1).toUpperCase();
  return `"${name}" is not really a ${ending.slice(1).toUpperCase()} file (its contents say ${says}); an upload refuses it`;
}

/** The problems with one file of the folder, as the checker words them. */
export function fileProblems(name: string, file: Unpacked): string[] {
  if (!file.ok) return [`"${name}" could not be unpacked from the zip; it is damaged`];
  const kind = importKindOf(name);
  const limit = kind === null ? 0 : importLimitOf(kind);
  return [
    name !== "test.json" && !SAFE_FILE_NAME.test(name)
      ? `"${name}": file names use small letters, digits, hyphens and dots only, no spaces`
      : null,
    file.over ? `"${name}" is larger than ${String(limit / 1_000_000)} MB` : null,
    realKindProblem(name, file.bytes),
  ].filter((problem): problem is string => problem !== null);
}

function titleOf(bytes: Uint8Array | undefined): string | null {
  const read = bytes === undefined ? null : readTestJson(bytes);
  const value = read?.ok === true ? read.value : null;
  if (typeof value !== "object" || value === null || !("title" in value)) return null;
  return typeof value.title === "string" ? value.title.slice(0, 120) : null;
}

/** The media the Test names that its folder holds, and notes for the files it does not name. */
function mediaOf(
  test: TestFile,
  files: ReadonlyMap<string, Unpacked>,
): { media: MediaToKeep[]; unnamed: string[] } {
  const media = namedMedia(test).flatMap((item) => {
    const file = files.get(item.name);
    return file?.ok === true ? [{ ...item, bytes: file.bytes }] : [];
  });
  const unnamed = [...files.keys()]
    .filter((name) => name !== "test.json" && !media.some((item) => item.name === name))
    .map((name) => `the folder has "${name}", which test.json does not name; it was not imported`);
  return { media, unnamed };
}

/** The folder's files checked, then its `test.json`; the media it names, ready to keep. */
export function checkFolder(files: ReadonlyMap<string, Unpacked>): FolderCheck {
  const json = files.get("test.json");
  const jsonBytes = json?.ok === true ? json.bytes : undefined;
  const problems = [...files].flatMap(([name, file]) => fileProblems(name, file));
  const check = jsonBytes === undefined ? null : checkTestJson(jsonBytes);
  if (check === null || !check.ok || problems.length > 0)
    return {
      ok: false,
      title: titleOf(jsonBytes),
      problems: [...problems, ...(check?.ok === false ? check.problems : [])],
    };
  const found = mediaOf(check.test, files);
  return {
    ok: true,
    test: check.test,
    notes: [...check.notes, ...found.unnamed],
    fileNotes: found.unnamed,
    media: found.media,
  };
}
