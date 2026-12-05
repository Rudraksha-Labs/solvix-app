import { z } from "zod";

import { getDatabase } from "@/lib/db";
import { errorResponse } from "@/lib/entry";
import { defineRoute, noInput } from "@/lib/entry/server";
import { ticketNumberParam } from "@/lib/forms/support";
import { fileStorage } from "@/modules/files";
import { screenshotAddress } from "@/modules/support";

import { readerForRoute } from "../../../../_server/premium";

/**
 * A support ticket's screenshot (ticket 41; story 172): for the Student whose ticket it is and
 * for an Admin, sent on to a short-lived signed address on the private store. Anyone else, an
 * unknown ticket, one without a screenshot or a visitor gets "not found", alike.
 */
export const GET = defineRoute(
  { params: z.strictObject({ number: ticketNumberParam }), query: noInput, body: noInput },
  async ({ params }, { logger }) => {
    const reader = await readerForRoute();
    const address =
      reader === null
        ? null
        : await screenshotAddress(getDatabase(), fileStorage(), {
            number: params.number,
            reader,
            at: new Date(),
          });
    logger.info("support screenshot opened", { ok: address !== null });
    if (address === null) return errorResponse("not_found");
    return new Response(null, {
      status: 303,
      headers: { location: address.url, "cache-control": "no-store" },
    });
  },
);
