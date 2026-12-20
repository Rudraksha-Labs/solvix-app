import { getDatabase } from "@/lib/db";
import { defineUploadRoute, noInput } from "@/lib/entry/server";
import { FILE_RULES } from "@/lib/forms/files";
import { fileStorage, UPLOAD_LIMITS, type StoreRefusal } from "@/modules/files";
import { keepPaymentPicture } from "@/modules/settings";

import { adminForRoute } from "../../../../_server/admin";
import { uploadTries } from "../../../../_server/uploads";

async function* once(bytes: Uint8Array): AsyncGenerator<Uint8Array> {
  await Promise.resolve();
  yield bytes;
}

/** Why a payment picture was refused, in words (spec, "Payment pictures are Files"). */
const PROBLEMS: Readonly<Partial<Record<StoreRefusal, string>>> = {
  too_large: "This picture is over 2 MB. Upload a smaller one.",
  wrong_type: "Upload a picture: PNG, JPG or WebP.",
  damaged: "This picture could not be read. Save it again from your payment app and upload it.",
};
const OTHER_PROBLEM = "The picture could not be kept. Try again.";

/**
 * A payment picture for Settings › Premium (Payment Methods work, ticket 02; stories 5 and 8):
 * the picture from the payment app, at most 2 MB, checked by its real content and re-encoded,
 * kept privately under a random name and unattached until the Admin saves (the hourly clean-up
 * removes it if they never do). Answers its id and a short-lived address for the preview. Only an
 * Admin, under the Test uploads' limit; anyone else gets "not found" before anything is read. The
 * picture and its address never appear in a log.
 */
export const POST = defineUploadRoute(
  {
    params: noInput,
    query: noInput,
    maxBodyBytes: FILE_RULES.image.maxBytes,
    contentTypes: ["image/png", "image/jpeg", "image/webp", "application/octet-stream"],
    allowed: adminForRoute,
    tooMany: uploadTries(UPLOAD_LIMITS.test),
  },
  async ({ body, actor }, { logger }) => {
    const kept = await keepPaymentPicture(getDatabase(), fileStorage(), {
      adminId: actor.userId,
      stream: once(body),
      at: new Date(),
    });
    logger.info("payment picture uploaded", { ok: kept.ok, bytes: body.byteLength });
    if (kept.ok)
      return Response.json({ kept: true, fileId: kept.fileId, previewUrl: kept.previewUrl });
    return Response.json(
      { kept: false, problem: PROBLEMS[kept.reason] ?? OTHER_PROBLEM },
      { status: 400 },
    );
  },
);
