import { getDatabase } from "@/lib/db";
import { errorResponse } from "@/lib/entry";
import { defineUploadRoute, noInput } from "@/lib/entry/server";
import { FILE_RULES } from "@/lib/forms/files";
import { fileStorage, type StoreRefusal, UPLOAD_LIMITS } from "@/modules/files";
import { keepScreenshot } from "@/modules/support";

import { studentForRoute } from "../../../_server/premium";
import { uploadTries } from "../../../_server/uploads";

async function* once(bytes: Uint8Array): AsyncGenerator<Uint8Array> {
  await Promise.resolve();
  yield bytes;
}

/** What to do when a screenshot is refused, in words (story 166). */
const PROBLEMS: Readonly<Partial<Record<StoreRefusal, string>>> = {
  too_large: "This picture is over 5 MB. Attach a smaller one.",
  wrong_type: "Attach a picture: PNG, JPG or WebP.",
  damaged: "This picture could not be read. Take a new screenshot and attach it.",
};
const OTHER_PROBLEM = "The picture could not be kept. Try again.";

/**
 * A screenshot from "Report a problem" (ticket 41; stories 166 and 172): its bytes, at most 5 MB,
 * checked by their real content and re-encoded, kept privately under a random name. Answers the
 * file's id for the ticket to name. Only a logged-in Student; anyone else gets "not found" before
 * anything is read. The picture never appears in a log.
 */
export const POST = defineUploadRoute(
  {
    params: noInput,
    query: noInput,
    maxBodyBytes: FILE_RULES.screenshot.maxBytes,
    contentTypes: ["image/png", "image/jpeg", "image/webp", "application/octet-stream"],
    allowed: studentForRoute,
    tooMany: uploadTries(UPLOAD_LIMITS.screenshot),
  },
  async ({ body, actor }, { logger }) => {
    const kept = await keepScreenshot(getDatabase(), fileStorage(), {
      studentId: actor.userId,
      stream: once(body),
      at: new Date(),
    });
    logger.info("support screenshot uploaded", { ok: kept.ok, bytes: body.byteLength });
    if (kept.ok) return Response.json({ kept: true, screenshotId: kept.fileId });
    if (kept.reason === "not_found" || kept.reason === "not_allowed")
      return errorResponse("not_found");
    return Response.json(
      { kept: false, problem: PROBLEMS[kept.reason] ?? OTHER_PROBLEM },
      { status: 400 },
    );
  },
);
