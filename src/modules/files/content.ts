import { fileTypeFromBuffer } from "file-type";
import { parseBuffer } from "music-metadata";

import { FILE_RULES, type FileFormat, type FileKind } from "@/lib/forms/files";

/**
 * Checking a file by its real content, never its name or declared type (spec, Security; story
 * 214): the format is found from the bytes, a picture is re-encoded (dropping anything hidden in
 * it), an audio file must hold a playable recording, and a PDF must look like one. Nothing in a
 * file is ever run.
 */

export type ContentRefusal = "wrong_type" | "damaged";

export type CheckedContent =
  | { readonly ok: true; readonly format: FileFormat; readonly bytes: Uint8Array }
  | { readonly ok: false; readonly reason: ContentRefusal };

/** The largest picture decoded, in pixels: stops a small file that unpacks into a huge one. */
const MAX_PIXELS = 40_000_000;
const QUALITY = 90;
const PDF_START = "%PDF-";
const PDF_END = "%%EOF";
const AUDIO_CODECS: Readonly<Record<"mp3" | "m4a", RegExp>> = {
  mp3: /^MPEG [12](\.5)? Layer 3$/,
  m4a: /AAC/,
};

const FOUND_FORMATS: Readonly<Record<string, FileFormat>> = {
  png: "png",
  jpg: "jpeg",
  webp: "webp",
  mp3: "mp3",
  m4a: "m4a",
  mp4: "m4a",
  pdf: "pdf",
};

/** The format the content really has, or null for anything Solvix does not keep. */
async function formatOf(bytes: Uint8Array): Promise<FileFormat | null> {
  const found = await fileTypeFromBuffer(bytes);
  return found === undefined ? null : (FOUND_FORMATS[found.ext] ?? null);
}

/** The picture drawn again from its pixels: metadata and anything after its end are gone. */
async function reencode(
  bytes: Uint8Array,
  format: "png" | "jpeg" | "webp",
): Promise<CheckedContent> {
  // Loaded only here, so the worker's bundle never needs the native library.
  const { default: sharp } = await import("sharp");
  try {
    const image = sharp(bytes, { limitInputPixels: MAX_PIXELS, failOn: "error" }).rotate();
    const options = format === "png" ? {} : { quality: QUALITY };
    const output = await image.toFormat(format, options).toBuffer();
    return { ok: true, format, bytes: new Uint8Array(output) };
  } catch {
    return { ok: false, reason: "damaged" };
  }
}

/** An audio file Solvix keeps holds one playable recording: sound, a length and no picture track. */
async function playable(bytes: Uint8Array, format: "mp3" | "m4a"): Promise<CheckedContent> {
  try {
    const { format: found } = await parseBuffer(bytes, undefined, { duration: true });
    const sound =
      found.hasAudio === true &&
      found.hasVideo !== true &&
      (found.duration ?? 0) > 0 &&
      (found.sampleRate ?? 0) > 0 &&
      AUDIO_CODECS[format].test(found.codec ?? "");
    return sound ? { ok: true, format, bytes } : { ok: false, reason: "damaged" };
  } catch {
    return { ok: false, reason: "damaged" };
  }
}

function wholePdf(bytes: Uint8Array): CheckedContent {
  const content = Buffer.from(bytes);
  const whole =
    content.subarray(0, PDF_START.length).toString("latin1") === PDF_START &&
    content.includes(PDF_END, Math.max(0, content.length - 1024), "latin1");
  return whole ? { ok: true, format: "pdf", bytes } : { ok: false, reason: "damaged" };
}

/** The content as Solvix keeps it, when it is of a format the kind takes and sound. */
export async function checkContent(kind: FileKind, bytes: Uint8Array): Promise<CheckedContent> {
  const format = await formatOf(bytes);
  if (format === null || !FILE_RULES[kind].formats.some((rule) => rule.format === format))
    return { ok: false, reason: "wrong_type" };
  if (format === "mp3" || format === "m4a") return playable(bytes, format);
  if (format === "pdf") return wholePdf(bytes);
  return reencode(bytes, format);
}
