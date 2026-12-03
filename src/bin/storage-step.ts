import { errorFields, type Logger } from "@/lib/logger";
import { ensureBucket, type StorageConfig } from "@/modules/files";

/**
 * The migrate step's file store (ticket 16): the bucket is made when it is missing (MinIO on this
 * machine starts empty); in production it exists already and this only looks. It never throws:
 * a store not yet reachable is logged and does not stop the deploy.
 */
export async function storageStep(deps: {
  readonly config: StorageConfig;
  readonly logger: Logger;
}): Promise<"ready" | "created" | "failed"> {
  try {
    const bucket = await ensureBucket(deps.config);
    deps.logger.info("file store ready", { bucket });
    return bucket;
  } catch (error) {
    deps.logger.error("file store not ready", errorFields(error));
    return "failed";
  }
}
