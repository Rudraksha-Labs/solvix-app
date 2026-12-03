import { z } from "zod";

import { zipFiles } from "@/lib/zip";

import packed from "./format-kit.json";

/**
 * The Standard Test Format's folder to download (story 232): the README, how to prepare a Test,
 * the instructions for an AI, the checker, the templates and the examples, packed into the
 * application by `pnpm format-kit` from `docs/solvix-test-format`. The whole folder is one zip;
 * each example folder is its own zip, ready to import.
 */

const kitSchema = z.strictObject({
  files: z.array(z.strictObject({ path: z.string(), base64: z.string() })),
});

const KIT = kitSchema.parse(packed).files.map((file) => ({
  path: file.path,
  bytes: new Uint8Array(Buffer.from(file.base64, "base64")),
}));

const EXAMPLE = /^examples\/([a-z0-9-]+)\//;

/** The whole folder's download name. */
export const WHOLE_KIT = "solvix-test-format";

/** The example folders, each a download of its own, in order. */
export const EXAMPLE_FOLDERS: readonly string[] = [
  ...new Set(KIT.flatMap((file) => EXAMPLE.exec(file.path)?.[1] ?? [])),
];

export type FormatDownload = { readonly fileName: string; readonly bytes: Uint8Array };

/** A download by its name: the whole folder, or one example folder; null for anything else. */
export function formatDownload(name: string): FormatDownload | null {
  if (name === WHOLE_KIT)
    return {
      fileName: `${WHOLE_KIT}.zip`,
      bytes: zipFiles(
        KIT.map((file) => ({ name: `${WHOLE_KIT}/${file.path}`, bytes: file.bytes })),
      ),
    };
  if (!EXAMPLE_FOLDERS.includes(name)) return null;
  const prefix = `examples/${name}/`;
  const files = KIT.filter((file) => file.path.startsWith(prefix)).map((file) => ({
    name: `${name}/${file.path.slice(prefix.length)}`,
    bytes: file.bytes,
  }));
  return { fileName: `${name}.zip`, bytes: zipFiles(files) };
}
