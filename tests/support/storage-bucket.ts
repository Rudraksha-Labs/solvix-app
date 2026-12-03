import { randomBytes } from "node:crypto";

import {
  DeleteBucketCommand,
  DeleteObjectsCommand,
  ListObjectsV2Command,
  S3Client,
} from "@aws-sdk/client-s3";

import { getEnv } from "@/lib/env";
import { ensureBucket, storageConfigFrom, type StorageConfig } from "@/modules/files";

/**
 * A bucket of its own for one test file, on the local MinIO (ticket 16): made before the file's
 * tests and emptied and removed after them. `create: false` leaves making it to the test.
 */
export function testBucket(prefix: string, options = { create: true }): StorageConfig {
  const config = {
    ...storageConfigFrom(getEnv()),
    bucket: `${prefix}-${randomBytes(6).toString("hex")}`,
  };
  if (options.create)
    beforeAll(async () => {
      await ensureBucket(config);
    });
  afterAll(async () => {
    await removeBucket(config);
  });
  return config;
}

async function removeBucket(config: StorageConfig): Promise<void> {
  const client = new S3Client({
    endpoint: config.endpoint,
    region: config.region,
    forcePathStyle: true,
    credentials: { accessKeyId: config.accessKeyId, secretAccessKey: config.secretAccessKey },
  });
  const listed = await client.send(new ListObjectsV2Command({ Bucket: config.bucket }));
  const Objects = (listed.Contents ?? []).map((item) => ({ Key: item.Key }));
  if (Objects.length > 0)
    await client.send(new DeleteObjectsCommand({ Bucket: config.bucket, Delete: { Objects } }));
  await client.send(new DeleteBucketCommand({ Bucket: config.bucket }));
}
