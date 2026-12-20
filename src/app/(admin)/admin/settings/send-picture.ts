import { z } from "zod";

import { FILE_RULES } from "@/lib/forms/files";

/**
 * Sending a payment picture to its upload address (Payment Methods work, ticket 02): the file's
 * bytes as they are; the server checks the content, keeps it unattached and answers its id and an
 * address to preview it, or why it was refused.
 */

export const PAYMENT_PICTURE_PATH = "/api/admin/uploads/payment-pictures";

export type SentPicture =
  | { readonly ok: true; readonly fileId: string; readonly previewUrl: string }
  | { readonly ok: false; readonly problem: string };

const answer = z.union([
  z.strictObject({ kept: z.literal(true), fileId: z.uuid(), previewUrl: z.string() }),
  z.strictObject({ kept: z.literal(false), problem: z.string() }),
]);

const TOO_LARGE = "This picture is over 2 MB. Upload a smaller one.";
const FAILED = "The picture could not be sent. Try again.";

export async function sendPaymentPicture(file: File): Promise<SentPicture> {
  if (file.size > FILE_RULES.image.maxBytes) return { ok: false, problem: TOO_LARGE };
  try {
    const response = await fetch(PAYMENT_PICTURE_PATH, {
      method: "POST",
      headers: { "content-type": file.type === "" ? "application/octet-stream" : file.type },
      body: file,
    });
    const parsed = answer.safeParse(await response.json());
    if (!parsed.success) return { ok: false, problem: FAILED };
    const sent = parsed.data;
    return sent.kept
      ? { ok: true, fileId: sent.fileId, previewUrl: sent.previewUrl }
      : { ok: false, problem: sent.problem };
  } catch {
    return { ok: false, problem: FAILED };
  }
}
