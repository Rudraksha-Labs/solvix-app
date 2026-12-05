import { z } from "zod";

import { getDatabase } from "@/lib/db";
import { errorResponse } from "@/lib/entry";
import { defineUploadRoute } from "@/lib/entry/server";
import { IMPORT_LIMITS } from "@/lib/forms/test-import";
import { SAFE_FILE_NAME } from "@/lib/test-format";
import { fileStorage, UPLOAD_LIMITS } from "@/modules/files";
import { addMissingFile } from "@/modules/question-bank";

import { adminForRoute } from "../../../../../../_server/admin";
import { uploadTries } from "../../../../../../_server/uploads";

const NOT_MISSING = "The Test does not miss a file of this name.";

async function* once(bytes: Uint8Array): AsyncGenerator<Uint8Array> {
  await Promise.resolve();
  yield bytes;
}

/**
 * Add a missing file from the Test's page (story 213): only a name the Test uses and does not
 * have yet, checked as an import checks it. Only an Admin; anyone else gets "not found".
 */
export const POST = defineUploadRoute(
  {
    params: z.strictObject({ id: z.uuid() }),
    query: z.strictObject({ name: z.string().regex(SAFE_FILE_NAME) }),
    maxBodyBytes: IMPORT_LIMITS.audio,
    contentTypes: [
      "image/png",
      "image/jpeg",
      "image/webp",
      "audio/mpeg",
      "audio/mp4",
      "audio/x-m4a",
      "application/octet-stream",
    ],
    allowed: adminForRoute,
    tooMany: uploadTries(UPLOAD_LIMITS.test),
  },
  async ({ params, query, body, actor }, { logger }) => {
    const added = await addMissingFile(getDatabase(), fileStorage(), {
      admin: actor,
      testId: params.id,
      name: query.name,
      stream: once(body),
      at: new Date(),
    });
    logger.info("test file added", { testId: params.id, ok: added.ok });
    if (added.ok) return Response.json({ added: true });
    if (added.reason === "refused")
      return Response.json({ added: false, problems: added.problems }, { status: 400 });
    if (added.reason === "not_missing")
      return Response.json({ added: false, problems: [NOT_MISSING] }, { status: 400 });
    return errorResponse("not_found");
  },
);
