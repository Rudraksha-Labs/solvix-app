import { z } from "zod";

import { getDatabase } from "@/lib/db";
import { errorResponse } from "@/lib/entry";
import { defineRoute, noInput } from "@/lib/entry/server";
import { fileStorage } from "@/modules/files";
import { proofAddress } from "@/modules/premium";

import { readerForRoute } from "../../../../_server/premium";

/**
 * A request's proof of payment (story 164): for the Student who sent it and for an Admin, sent on
 * to a short-lived signed address on the private store. Anyone else, an unknown request or a
 * visitor gets "not found", alike. The proof is never served from Solvix's own origin.
 */
export const GET = defineRoute(
  { params: z.strictObject({ id: z.uuid() }), query: noInput, body: noInput },
  async ({ params }, { logger }) => {
    const reader = await readerForRoute();
    const address =
      reader === null
        ? null
        : await proofAddress(getDatabase(), fileStorage(), {
            requestId: params.id,
            reader,
            at: new Date(),
          });
    logger.info("proof of payment opened", { ok: address !== null });
    if (address === null) return errorResponse("not_found");
    return new Response(null, {
      status: 303,
      headers: { location: address.url, "cache-control": "no-store" },
    });
  },
);
