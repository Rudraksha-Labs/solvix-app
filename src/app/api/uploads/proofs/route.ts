import { getDatabase } from "@/lib/db";
import { errorResponse } from "@/lib/entry";
import { defineUploadRoute, noInput } from "@/lib/entry/server";
import { FILE_RULES } from "@/lib/forms/files";
import { fileStorage, type StoreRefusal, UPLOAD_LIMITS } from "@/modules/files";
import { keepProof } from "@/modules/premium";

import { studentForRoute } from "../../../_server/premium";
import { uploadTries } from "../../../_server/uploads";

async function* once(bytes: Uint8Array): AsyncGenerator<Uint8Array> {
  await Promise.resolve();
  yield bytes;
}

/** What to do when a proof is refused, in words (story 155). */
const PROBLEMS: Readonly<Partial<Record<StoreRefusal, string>>> = {
  too_large: "This file is over 5 MB. Attach a smaller picture or PDF.",
  wrong_type: "Attach a picture (PNG, JPG or WebP) or a PDF of your payment.",
  damaged: "This file could not be read. Take a new screenshot and attach it.",
};
const OTHER_PROBLEM = "The file could not be kept. Try again.";

/**
 * A proof of payment from the Premium Request page (ticket 37; stories 155 and 164): its bytes,
 * at most 5 MB, checked by their real content (a picture is re-encoded) and kept privately under
 * a random name. Answers the file's id for the request to name. Only a logged-in Student; anyone
 * else gets "not found" before anything is read. The proof never appears in a log.
 */
export const POST = defineUploadRoute(
  {
    params: noInput,
    query: noInput,
    maxBodyBytes: FILE_RULES.proof.maxBytes,
    contentTypes: [
      "image/png",
      "image/jpeg",
      "image/webp",
      "application/pdf",
      "application/octet-stream",
    ],
    allowed: studentForRoute,
    tooMany: uploadTries(UPLOAD_LIMITS.proof),
  },
  async ({ body, actor }, { logger }) => {
    const kept = await keepProof(getDatabase(), fileStorage(), {
      studentId: actor.userId,
      stream: once(body),
      at: new Date(),
    });
    logger.info("proof of payment uploaded", { ok: kept.ok, bytes: body.byteLength });
    if (kept.ok) return Response.json({ kept: true, proofId: kept.fileId });
    if (kept.reason === "not_found" || kept.reason === "not_allowed")
      return errorResponse("not_found");
    return Response.json(
      { kept: false, problem: PROBLEMS[kept.reason] ?? OTHER_PROBLEM },
      { status: 400 },
    );
  },
);
