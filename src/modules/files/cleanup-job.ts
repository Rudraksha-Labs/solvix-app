import { and, inArray, isNull, lte } from "drizzle-orm";
import { z } from "zod";

import type { Database } from "@/lib/db";
import { defineJob, defineQueueable, type JobDefinition } from "@/lib/entry";

import type { FileStorage } from "./storage";
import { files } from "./tables";

/**
 * Every hour (ticket 16): a file or upload not attached to anything a day after it was asked for
 * is removed from the store, then forgotten. If the store cannot be reached the records stay, so
 * the next run tries again.
 */
export const UNATTACHED_FILES_CRON = "23 * * * *";

const DAY_MS = 24 * 60 * 60 * 1000;
/** Files removed in one run; anything left is removed by the next. */
const BATCH = 500;

const unattachedFilesSchema = z.strictObject({});

const UNATTACHED_FILES_SPEC = { name: "unattached-files", schema: unattachedFilesSchema };

/** The job as the sending side sees it (it is safe to run twice). */
export const UNATTACHED_FILES = defineQueueable(UNATTACHED_FILES_SPEC);

export type UnattachedFilesDeps = {
  readonly db: Database;
  readonly storage: FileStorage;
  readonly now: () => Date;
};

/**
 * The records go first, in a transaction that is undone if the store fails: a file attached at
 * the same moment is either attached first (and kept) or no longer there to attach.
 */
async function removeUnattached(deps: UnattachedFilesDeps): Promise<number> {
  const cutoff = new Date(deps.now().getTime() - DAY_MS);
  const due = and(isNull(files.attachedAt), lte(files.createdAt, cutoff));
  return deps.db.transaction(async (tx) => {
    const batch = tx.select({ id: files.id }).from(files).where(due).limit(BATCH);
    const rows = await tx
      .delete(files)
      .where(and(inArray(files.id, batch), due))
      .returning({ incomingKey: files.incomingKey, storedKey: files.storedKey });
    const keys = rows.flatMap((row) => [row.incomingKey, row.storedKey]);
    if (rows.length > 0) await deps.storage.remove(keys.filter((key) => key !== null));
    return rows.length;
  });
}

export function unattachedFilesJob(
  deps: UnattachedFilesDeps,
): JobDefinition<typeof unattachedFilesSchema> {
  return defineJob({
    ...UNATTACHED_FILES_SPEC,
    handler: async (_data, context) => {
      const removed = await removeUnattached(deps);
      context.logger.info("unattached files removed", { removed });
    },
  });
}
