import { z } from "zod";

/**
 * Sending a picture or a recording from the form (stories 219, 221 and 222) to the form's upload
 * route, under the name the form gives it. The server checks the file by its content; what it
 * answers is checked too before it is shown.
 */

const answerSchema = z.union([
  z.strictObject({ added: z.literal(true), name: z.string(), url: z.string().nullable() }),
  z.strictObject({ added: z.literal(false), problems: z.array(z.string()) }),
]);

export type FileSent =
  | { readonly ok: true; readonly name: string; readonly url: string | null }
  | { readonly ok: false; readonly problems: readonly string[] };

const FAILED = "The file did not go through. Check the connection and try again.";
const TOO_LARGE = "The file is too large.";

const EXTENSIONS: Readonly<Record<string, string>> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "audio/mpeg": "mp3",
  "audio/mp4": "m4a",
  "audio/x-m4a": "m4a",
};

/** The file's name in the Test: a plain stem, and the ending its type or its own name gives. */
export function fileNameFor(stem: string, file: File): string {
  const own = /\.([a-z0-9]{2,4})$/i.exec(file.name)?.[1]?.toLowerCase();
  const ending = EXTENSIONS[file.type] ?? own ?? "bin";
  return `${stem}.${ending}`;
}

export async function sendFormFile(testId: string, name: string, file: File): Promise<FileSent> {
  try {
    const response = await fetch(
      `/api/admin/uploads/tests/${encodeURIComponent(testId)}/form-files?name=${encodeURIComponent(name)}`,
      {
        method: "POST",
        headers: { "content-type": file.type || "application/octet-stream" },
        body: file,
      },
    );
    if (response.status === 413) return { ok: false, problems: [TOO_LARGE] };
    const answer = answerSchema.safeParse(await response.json().catch(() => null));
    if (!answer.success) return { ok: false, problems: [FAILED] };
    return answer.data.added
      ? { ok: true, name: answer.data.name, url: answer.data.url }
      : { ok: false, problems: answer.data.problems };
  } catch {
    return { ok: false, problems: [FAILED] };
  }
}
