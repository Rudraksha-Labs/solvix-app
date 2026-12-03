import { z } from "zod";

import { getDatabase } from "@/lib/db";
import { errorResponse } from "@/lib/entry";
import { defineRoute, noInput } from "@/lib/entry/server";
import { fileStorage } from "@/modules/files";
import { exportTest } from "@/modules/question-bank";

import { adminForRoute } from "../../../../../_server/admin";

/**
 * Download a Test as a folder in the Standard Test Format (story 230): `test.json` with its
 * pictures and recordings, zipped, ready to import again. It holds the accepted answers, so
 * only an Admin may have it; anyone else gets "not found". Never cached.
 */
export const GET = defineRoute(
  { params: z.strictObject({ id: z.uuid() }), query: noInput, body: noInput },
  async ({ params }, { logger }) => {
    if ((await adminForRoute()) === null) return errorResponse("not_found");
    const download = await exportTest(getDatabase(), fileStorage(), params.id);
    logger.info("test downloaded", { testId: params.id, found: download !== null });
    if (download === null) return errorResponse("not_found");
    return new Response(download.bytes.slice(), {
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="${download.fileName}"`,
        "Cache-Control": "private, no-store",
      },
    });
  },
);
