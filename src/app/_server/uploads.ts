import "server-only";

import { getDatabase } from "@/lib/db";
import {
  checkTries,
  createRateLimiter,
  postgresRateLimitStore,
  type TryLimit,
} from "@/lib/rate-limit";
import { clientAddress } from "@/lib/security/address";
import type { Uploader } from "@/modules/files";

/**
 * The limit on an upload address (ticket 44; UPLOAD_LIMITS), counted in PostgreSQL by the
 * uploader and by their network address, before the body is read.
 */
export function uploadTries(
  limit: TryLimit,
): (actor: Uploader, request: Request) => Promise<boolean> {
  return async (actor, request) => {
    const limiter = createRateLimiter(postgresRateLimitStore(getDatabase()));
    const trier = { address: clientAddress(request.headers), account: actor.userId };
    return !(await checkTries(limiter, limit, trier)).allowed;
  };
}
