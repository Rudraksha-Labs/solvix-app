import { FILE_RULES } from "@/lib/forms/files";
import { PROOF_UPLOAD_PATH } from "@/lib/forms/premium";

/**
 * The proof of payment, in the browser (story 155): checked before it is sent so the Student is
 * told at once, then sent to the upload address, where the server checks its real content again
 * and keeps it privately. Answers the kept file's id, or what to do.
 */

export const PROOF_WORDS = {
  missing: "Attach the picture or PDF of your payment first.",
  tooLarge: "This file is over 5 MB. Attach a smaller picture or PDF.",
  wrongType: "Attach a picture (PNG, JPG or WebP) or a PDF of your payment.",
  failed: "The file could not be sent. Check your connection and try again.",
  slowDown: "You have sent several files in a short time. Wait a while, then try again.",
} as const;

/** A request sent one time too many in a short time (ticket 44; PREMIUM_LIMITS). */
export function slowDownWords(seconds: number): string {
  const minutes = Math.max(1, Math.ceil(seconds / 60));
  return `You have sent several requests in a short time. Try again in ${String(minutes)} minute${minutes === 1 ? "" : "s"}.`;
}

const TYPES = new Set(FILE_RULES.proof.formats.map((format) => format.contentType));

/** What is wrong with the chosen file before it is sent, or null. */
export function proofProblem(file: File | null): string | null {
  if (file === null) return PROOF_WORDS.missing;
  if (file.size > FILE_RULES.proof.maxBytes) return PROOF_WORDS.tooLarge;
  if (file.type !== "" && !TYPES.has(file.type)) return PROOF_WORDS.wrongType;
  return null;
}

export type Sent =
  | { readonly ok: true; readonly proofId: string }
  | { readonly ok: false; readonly problem: string };

function answerOf(body: unknown): Sent {
  if (typeof body !== "object" || body === null) return { ok: false, problem: PROOF_WORDS.failed };
  if ("proofId" in body && typeof body.proofId === "string")
    return { ok: true, proofId: body.proofId };
  if ("problem" in body && typeof body.problem === "string")
    return { ok: false, problem: body.problem };
  return { ok: false, problem: PROOF_WORDS.failed };
}

/** Sends the file's bytes to the upload address. */
export async function sendProof(file: File): Promise<Sent> {
  try {
    const response = await fetch(PROOF_UPLOAD_PATH, {
      method: "POST",
      headers: { "content-type": file.type === "" ? "application/octet-stream" : file.type },
      body: file,
    });
    if (response.status === 413) return { ok: false, problem: PROOF_WORDS.tooLarge };
    if (response.status === 429) return { ok: false, problem: PROOF_WORDS.slowDown };
    return answerOf(await response.json());
  } catch {
    return { ok: false, problem: PROOF_WORDS.failed };
  }
}
