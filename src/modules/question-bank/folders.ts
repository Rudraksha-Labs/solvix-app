import { importKindOf } from "@/lib/forms/test-import";
import type { ZipEntry } from "@/lib/zip/server";

/**
 * Sorting a zip's files into Test folders (README section 2; decision 108): each folder with a
 * `test.json` is one Test. Hidden files and files of any other kind are refused and reported;
 * the rest wait to be read. A name is only a label and a key, never a path.
 */

export type Folder = {
  /** The folder's name inside the zip; "" for the zip's top level. */
  readonly name: string;
  readonly entries: ReadonlyMap<string, ZipEntry>;
};

export type Sorted = { readonly folders: readonly Folder[]; readonly problems: readonly string[] };

type Place = { readonly folder: string; readonly base: string };

function placeOf(name: string): Place {
  const parts = name.split("/");
  return { folder: parts.slice(0, -1).join("/"), base: parts.at(-1) ?? "" };
}

const isHidden = (name: string): boolean =>
  name.split("/").some((part) => part.startsWith(".") || part === "__MACOSX");

function refusalOf(entry: ZipEntry, place: Place, seen: ReadonlySet<string>): string | null {
  if (isHidden(entry.name)) return `${entry.name}: a hidden file; it is refused`;
  if (importKindOf(place.base) === null)
    return `${entry.name}: not an allowed file (only test.json, PNG, JPG, WebP, MP3 and M4A); it is refused`;
  if (seen.has(entry.name)) return `${entry.name}: is in the zip twice; the second is refused`;
  return null;
}

/** The zip's files by folder, and the files refused before any is read. */
export function sortIntoFolders(entries: readonly ZipEntry[]): Sorted {
  const folders = new Map<string, Map<string, ZipEntry>>();
  const problems: string[] = [];
  const seen = new Set<string>();
  entries.forEach((entry) => {
    const place = placeOf(entry.name);
    const refusal = refusalOf(entry, place, seen);
    seen.add(entry.name);
    if (refusal !== null) {
      problems.push(refusal);
      return;
    }
    const folder = folders.get(place.folder) ?? new Map<string, ZipEntry>();
    folders.set(place.folder, folder.set(place.base, entry));
  });
  return { folders: [...folders].map(([name, found]) => ({ name, entries: found })), problems };
}
