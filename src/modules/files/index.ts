/**
 * The Files module (TRD, section 4). Its public interface: the only file other code imports.
 *
 * Responsible for: Private uploads and downloads in Cloudflare R2.
 *
 * Interface, in words: A signed address to upload; a signed address to read, after a permission
 * check; store a stream under a random name.
 *
 * Built (ticket 16): an upload address for a kind the person may upload (a Test's pictures and
 * recordings by Admins; proofs of payment and support screenshots by Students), finishing an
 * upload by checking its real content and size and keeping it under a new random name (pictures
 * re-encoded, audio playable), storing a stream the server reads itself (imports, ticket 17),
 * attaching a file to what it belongs to, a file's facts, a short-lived read address given only
 * when the calling module's check allows, and the job that removes uploads never attached after a
 * day; a kept file's bytes for a module that sends it itself, and releasing a file nothing
 * needs any more (ticket 18); whether a kept file is still in the store (ticket 26). The store is a port: R2 or MinIO through `s3Storage`, a fake in tests.
 *
 * Its table lives in `tables.ts` here and is used by no other module
 * (`solvix/module-boundaries`).
 */
export { contentDigest, fileDigests, filesWithDigest } from "./digests";
export { finishUpload, requestUpload, storeStream } from "./files";
export { UPLOAD_LIMITS } from "./limits";
export type { RequestUploadResult, StoreRefusal, StoreResult, UploadAddress } from "./files";
export {
  attachFile,
  discardFile,
  fileBytes,
  fileFacts,
  fileStillKept,
  readAddress,
  releaseFile,
  uploaderOrAdmin,
} from "./reads";
export type { ReadAddress } from "./reads";
export type { FileFacts, Uploader } from "./rows";
export type { FileStorage, SignedRead, SignedUpload, StoredRead } from "./storage";
export type { FileFormat, FileKind } from "@/lib/forms/files";
export { UNATTACHED_FILES, UNATTACHED_FILES_CRON, unattachedFilesJob } from "./cleanup-job";
export type { UnattachedFilesDeps } from "./cleanup-job";
export { ensureBucket, s3Storage, storageConfigFrom } from "./s3-storage";
export type { StorageConfig } from "./s3-storage";
export { fileStorage } from "./default-storage";
