import { getEnv } from "@/lib/env";

import { s3Storage, storageConfigFrom } from "./s3-storage";
import type { FileStorage } from "./storage";

let shared: FileStorage | undefined;

/** This process's file store, from the checked environment on first use (R2, or MinIO locally). */
export function fileStorage(): FileStorage {
  shared ??= s3Storage(storageConfigFrom(getEnv()));
  return shared;
}
