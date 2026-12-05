import { z } from "zod";

import { getDatabase } from "@/lib/db";
import { defineUploadRoute, noInput } from "@/lib/entry/server";
import { IMPORT_LIMITS } from "@/lib/forms/test-import";
import { fileStorage, UPLOAD_LIMITS } from "@/modules/files";
import { importTests, videoCheck } from "@/modules/question-bank";

import { adminForRoute } from "../../../../_server/admin";
import { uploadTries } from "../../../../_server/uploads";

/**
 * Import a Test (stories 211 to 214): the browser sends a zip of one Test folder or many (the
 * files of one folder chosen together are zipped by the page first). Only an Admin; anyone else
 * gets "not found" before the body is read. Each YouTube video a Listening Test names is checked
 * with YouTube (ticket 26). The answer is the report of every Test. The log
 * holds counts only, never a name or a file's content.
 */
export const POST = defineUploadRoute(
  {
    params: noInput,
    query: z.strictObject({ name: z.string().min(1).max(200) }),
    maxBodyBytes: IMPORT_LIMITS.zipBytes,
    contentTypes: ["application/zip", "application/x-zip-compressed", "application/octet-stream"],
    allowed: adminForRoute,
    tooMany: uploadTries(UPLOAD_LIMITS.test),
  },
  async ({ query, body, actor }, { logger }) => {
    const report = await importTests(getDatabase(), fileStorage(), {
      admin: actor,
      zip: body,
      sourceName: query.name,
      at: new Date(),
      checkVideo: videoCheck(),
    });
    logger.info("tests imported", {
      importId: report.importId,
      refusedWhole: report.refusedWhole !== null,
      tests: report.tests.length,
      refused: report.tests.filter((test) => test.outcome === "refused").length,
    });
    return Response.json({ report });
  },
);
