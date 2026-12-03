import { z } from "zod";

/**
 * Private files (ticket 16; stories 164, 172 and 222; spec, Security): the kinds of file Solvix
 * keeps, the formats each takes and how large it may be. Safe to import in the browser, so a page
 * can say the limit before an upload; the server checks the real content again after it.
 */

export const FILE_KINDS = ["image", "audio", "proof", "screenshot"] as const;
export type FileKind = (typeof FILE_KINDS)[number];

export const FILE_FORMATS = ["png", "jpeg", "webp", "mp3", "m4a", "pdf"] as const;
export type FileFormat = (typeof FILE_FORMATS)[number];

export type FormatRule = { readonly format: FileFormat; readonly contentType: string };

export type FileRule = {
  readonly formats: readonly FormatRule[];
  readonly maxBytes: number;
};

const MB = 1024 * 1024;

const PICTURES: readonly FormatRule[] = [
  { format: "png", contentType: "image/png" },
  { format: "jpeg", contentType: "image/jpeg" },
  { format: "webp", contentType: "image/webp" },
];

/**
 * Story 222: a Test's pictures (PNG, JPG or WebP, 2 MB) and recordings (MP3 or M4A, 50 MB).
 * Story 164: a proof of payment, a picture or a PDF (5 MB). Story 172: a support screenshot, a
 * picture (5 MB). Every picture is re-encoded before it is kept.
 */
export const FILE_RULES: Readonly<Record<FileKind, FileRule>> = {
  image: { formats: PICTURES, maxBytes: 2 * MB },
  audio: {
    formats: [
      { format: "mp3", contentType: "audio/mpeg" },
      { format: "m4a", contentType: "audio/mp4" },
    ],
    maxBytes: 50 * MB,
  },
  proof: {
    formats: [...PICTURES, { format: "pdf", contentType: "application/pdf" }],
    maxBytes: 5 * MB,
  },
  screenshot: { formats: PICTURES, maxBytes: 5 * MB },
};

/** The content type Solvix stores and serves for a format. */
export function contentTypeOf(format: FileFormat): string {
  const found = Object.values(FILE_RULES)
    .flatMap((rule) => rule.formats)
    .find((rule) => rule.format === format);
  return found?.contentType ?? "application/octet-stream";
}

const LONGEST_TYPE = 64;

/** What the browser sends to ask for an upload address: the kind, the size and the type. */
export const uploadRequestSchema = z
  .strictObject({
    kind: z.enum(FILE_KINDS),
    bytes: z.number().int().min(1),
    contentType: z.string().max(LONGEST_TYPE),
  })
  .superRefine((request, context) => {
    const rule = FILE_RULES[request.kind];
    if (request.bytes > rule.maxBytes)
      context.addIssue({ code: "custom", path: ["bytes"], message: "This file is too large." });
    if (!rule.formats.some((format) => format.contentType === request.contentType))
      context.addIssue({
        code: "custom",
        path: ["contentType"],
        message: "This kind of file is not accepted.",
      });
  });

export type UploadRequest = z.infer<typeof uploadRequestSchema>;
