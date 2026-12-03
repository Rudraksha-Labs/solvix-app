/**
 * Importing Tests (ticket 17; README section 3; story 214): the files an import accepts and its
 * limits, as `docs/solvix-test-format/check.py` has them. Safe in the browser, so the page can
 * say the limits before an upload; the server checks everything again.
 */

const MB = 1_000_000;

export const IMPORT_LIMITS = {
  /** The zip as uploaded. */
  zipBytes: 200 * MB,
  /** Files inside the zip. */
  files: 300,
  /** Everything in the zip, unpacked. */
  unpackedBytes: 500 * MB,
  json: 2 * MB,
  image: 2 * MB,
  audio: 50 * MB,
} as const;

export type ImportFileKind = "json" | "image" | "audio";

const ENDINGS: Readonly<Record<string, Exclude<ImportFileKind, "json">>> = {
  ".png": "image",
  ".jpg": "image",
  ".jpeg": "image",
  ".webp": "image",
  ".mp3": "audio",
  ".m4a": "audio",
};

/** The file's ending in small letters, with its dot ("" for none). */
export function endingOf(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot <= 0 ? "" : name.slice(dot).toLowerCase();
}

/** What kind of file a name says it is, or null for a name an import refuses. */
export function importKindOf(name: string): ImportFileKind | null {
  if (name === "test.json") return "json";
  return ENDINGS[endingOf(name)] ?? null;
}

/** The size limit of a file of this kind. */
export function importLimitOf(kind: ImportFileKind): number {
  return IMPORT_LIMITS[kind];
}

/** What the file input accepts: a zip, or the files of one Test folder. */
export const IMPORT_ACCEPT = [".zip", ".json", ...Object.keys(ENDINGS)].join(",");
