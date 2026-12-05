import { z } from "zod";

import { getDatabase } from "@/lib/db";
import { errorResponse } from "@/lib/entry";
import { defineUploadRoute } from "@/lib/entry/server";
import { IMPORT_LIMITS } from "@/lib/forms/test-import";
import { SAFE_FILE_NAME } from "@/lib/test-format";
import { fileStorage, UPLOAD_LIMITS } from "@/modules/files";
import { addWorkFile, workAddresses } from "@/modules/question-bank";

import { adminForRoute } from "../../../../../../_server/admin";
import { uploadTries } from "../../../../../../_server/uploads";

async function* once(bytes: Uint8Array): AsyncGenerator<Uint8Array> {
  await Promise.resolve();
  yield bytes;
}

/**
 * A picture or recording from the entry form (stories 219, 221 and 222): a Writing task's picture
 * or a Listening part's audio file, under the name the form gives it, checked by content as an
 * import checks it and kept privately. Answers a short-lived address to show or play it. Only an
 * Admin; anyone else gets "not found".
 */
export const POST = defineUploadRoute(
  {
    params: z.strictObject({ id: z.uuid() }),
    query: z.strictObject({ name: z.string().max(100).regex(SAFE_FILE_NAME) }),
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
    const db = getDatabase();
    const at = new Date();
    const added = await addWorkFile(db, fileStorage(), {
      ...{ admin: actor, testId: params.id, name: query.name },
      ...{ stream: once(body), at },
    });
    logger.info("test form file added", { testId: params.id, ok: added.ok });
    if (!added.ok && added.reason === "refused")
      return Response.json({ added: false, problems: added.problems }, { status: 400 });
    if (!added.ok) return errorResponse("not_found");
    const addresses = await workAddresses(db, fileStorage(), { testId: params.id, at });
    const url = addresses.find((item) => item.name === added.name)?.url ?? null;
    return Response.json({ added: true, name: added.name, url });
  },
);
