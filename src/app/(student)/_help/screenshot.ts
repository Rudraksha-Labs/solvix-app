import { FILE_RULES } from "@/lib/forms/files";
import { SCREENSHOT_UPLOAD_PATH } from "@/lib/forms/support";

/**
 * The screenshot, in the browser (story 166): checked before it is sent so the Student is told
 * at once, then sent to the upload address, where the server checks its real content again,
 * re-encodes it and keeps it privately. Answers the kept file's id, or what to do.
 */

export const SCREENSHOT_WORDS = {
  tooLarge: "This picture is over 5 MB. Attach a smaller one.",
  wrongType: "Attach a picture: PNG, JPG or WebP.",
  failed: "The picture could not be sent. Check your connection and try again.",
  slowDown:
    "You have sent several pictures in a short time. Send the report without one, or try again later.",
} as const;

const TYPES = new Set(FILE_RULES.screenshot.formats.map((format) => format.contentType));

/** What is wrong with the chosen picture before it is sent, or null (none chosen is fine). */
export function screenshotProblem(file: File | null): string | null {
  if (file === null) return null;
  if (file.size > FILE_RULES.screenshot.maxBytes) return SCREENSHOT_WORDS.tooLarge;
  if (file.type !== "" && !TYPES.has(file.type)) return SCREENSHOT_WORDS.wrongType;
  return null;
}

export type SentScreenshot =
  | { readonly ok: true; readonly screenshotId: string }
  | { readonly ok: false; readonly problem: string };

function answerOf(body: unknown): SentScreenshot {
  if (typeof body !== "object" || body === null)
    return { ok: false, problem: SCREENSHOT_WORDS.failed };
  if ("screenshotId" in body && typeof body.screenshotId === "string")
    return { ok: true, screenshotId: body.screenshotId };
  if ("problem" in body && typeof body.problem === "string")
    return { ok: false, problem: body.problem };
  return { ok: false, problem: SCREENSHOT_WORDS.failed };
}

/** Sends the picture's bytes to the upload address. */
export async function sendScreenshot(file: File): Promise<SentScreenshot> {
  try {
    const response = await fetch(SCREENSHOT_UPLOAD_PATH, {
      method: "POST",
      headers: { "content-type": file.type === "" ? "application/octet-stream" : file.type },
      body: file,
    });
    if (response.status === 413) return { ok: false, problem: SCREENSHOT_WORDS.tooLarge };
    if (response.status === 429) return { ok: false, problem: SCREENSHOT_WORDS.slowDown };
    return answerOf(await response.json());
  } catch {
    return { ok: false, problem: SCREENSHOT_WORDS.failed };
  }
}
