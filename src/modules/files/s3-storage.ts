import {
  CreateBucketCommand,
  DeleteObjectsCommand,
  GetObjectCommand,
  HeadBucketCommand,
  PutObjectCommand,
  S3Client,
  S3ServiceException,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

import type { Env } from "@/lib/env";

import type { FileStorage, StoredRead } from "./storage";

/**
 * The file store through the S3 API (TRD: Files): Cloudflare R2 in production, MinIO on this
 * machine. The server reaches the store at `endpoint`; addresses for the browser are signed for
 * `publicEndpoint` (in Docker the two differ). Every object is private.
 */

export type StorageConfig = {
  /** Where the server reaches the store. */
  readonly endpoint: string;
  /** Where the browser reaches it; signed addresses name this host. */
  readonly publicEndpoint: string;
  readonly bucket: string;
  readonly region: string;
  readonly accessKeyId: string;
  readonly secretAccessKey: string;
};

/** Keys removed in one request (the S3 API's own limit). */
const DELETE_BATCH = 1000;
const NOT_FOUND = 404;

export function storageConfigFrom(env: Env): StorageConfig {
  return {
    endpoint: env.STORAGE_INTERNAL_ENDPOINT ?? env.STORAGE_ENDPOINT,
    publicEndpoint: env.STORAGE_ENDPOINT,
    bucket: env.STORAGE_BUCKET,
    region: env.STORAGE_REGION,
    accessKeyId: env.STORAGE_ACCESS_KEY_ID,
    secretAccessKey: env.STORAGE_SECRET_ACCESS_KEY,
  };
}

function clientFor(config: StorageConfig, endpoint: string): S3Client {
  return new S3Client({
    endpoint,
    region: config.region,
    forcePathStyle: true,
    // No checksum is added to a signed upload, so the browser's PUT matches its signature.
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
    credentials: { accessKeyId: config.accessKeyId, secretAccessKey: config.secretAccessKey },
  });
}

function isNotFound(error: unknown): boolean {
  return error instanceof S3ServiceException && error.$metadata.httpStatusCode === NOT_FOUND;
}

const RANGE_NOT_SATISFIABLE = 416;

/** A failed read: no object, or an empty one (which no range can be read from). */
function failedRead(error: unknown): StoredRead {
  if (!(error instanceof S3ServiceException)) throw error;
  if (error.$metadata.httpStatusCode === RANGE_NOT_SATISFIABLE)
    return { found: true, tooLarge: false, bytes: new Uint8Array(0) };
  if (error.$metadata.httpStatusCode === NOT_FOUND || error.name === "NoSuchKey")
    return { found: false };
  throw error;
}

/**
 * Reads at most one byte more than `maxBytes`, so a large object is never downloaded whole: that
 * one extra byte says it is too large.
 */
async function readObject(
  client: S3Client,
  bucket: string,
  key: string,
  maxBytes: number,
): Promise<StoredRead> {
  try {
    const range = `bytes=0-${String(maxBytes)}`;
    const object = await client.send(
      new GetObjectCommand({ Bucket: bucket, Key: key, Range: range }),
    );
    const bytes = (await object.Body?.transformToByteArray()) ?? new Uint8Array(0);
    return bytes.byteLength > maxBytes
      ? { found: true, tooLarge: true }
      : { found: true, tooLarge: false, bytes };
  } catch (error) {
    return failedRead(error);
  }
}

async function removeObjects(
  client: S3Client,
  bucket: string,
  keys: readonly string[],
): Promise<void> {
  for (let start = 0; start < keys.length; start += DELETE_BATCH) {
    const Objects = keys.slice(start, start + DELETE_BATCH).map((Key) => ({ Key }));
    await client.send(
      new DeleteObjectsCommand({ Bucket: bucket, Delete: { Objects, Quiet: true } }),
    );
  }
}

export function s3Storage(config: StorageConfig): FileStorage {
  const client = clientFor(config, config.endpoint);
  const signer = clientFor(config, config.publicEndpoint);
  const Bucket = config.bucket;
  return {
    put: async (Key, Body, ContentType) => {
      await client.send(new PutObjectCommand({ Bucket, Key, Body, ContentType }));
    },
    read: (key, maxBytes) => readObject(client, Bucket, key, maxBytes),
    remove: (keys) => removeObjects(client, Bucket, keys),
    signUpload: (Key, upload) =>
      getSignedUrl(
        signer,
        new PutObjectCommand({
          Bucket,
          Key,
          ContentType: upload.contentType,
          ContentLength: upload.bytes,
        }),
        {
          expiresIn: upload.expiresInSeconds,
          signableHeaders: new Set(["content-type", "content-length"]),
        },
      ),
    signRead: (Key, read) =>
      getSignedUrl(
        signer,
        new GetObjectCommand({
          Bucket,
          Key,
          ResponseContentType: read.contentType,
          ResponseContentDisposition: read.disposition,
        }),
        { expiresIn: read.expiresInSeconds },
      ),
  };
}

/**
 * Makes the bucket when it is missing (MinIO on this machine starts empty); in production the
 * bucket already exists and this only looks. Run by the migrate step.
 */
export async function ensureBucket(config: StorageConfig): Promise<"ready" | "created"> {
  const client = clientFor(config, config.endpoint);
  try {
    await client.send(new HeadBucketCommand({ Bucket: config.bucket }));
    return "ready";
  } catch (error) {
    if (!isNotFound(error)) throw error;
  }
  await client.send(new CreateBucketCommand({ Bucket: config.bucket }));
  return "created";
}
