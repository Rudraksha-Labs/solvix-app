import { z } from "zod";

import { errorResponse } from "@/lib/entry";
import { defineRoute, noInput } from "@/lib/entry/server";
import { formatDownload } from "@/modules/question-bank";

import { adminForRoute } from "../../../../_server/admin";

/**
 * The Standard Test Format to download (story 232): the whole folder, or one example folder, as
 * a zip. Only an Admin; anyone else gets "not found".
 */
export const GET = defineRoute(
  {
    params: z.strictObject({ name: z.string().regex(/^[a-z0-9-]{1,80}$/) }),
    query: noInput,
    body: noInput,
  },
  async ({ params }) => {
    if ((await adminForRoute()) === null) return errorResponse("not_found");
    const download = formatDownload(params.name);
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
