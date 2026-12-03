/**
 * The file store port (TRD: Files): an S3-compatible bucket, Cloudflare R2 in production and MinIO
 * on this machine (`s3-storage.ts`), a fake in the domain tests. Every object is private: the
 * browser reaches one only through a signed address that stops working after a short time.
 */

/** What reading an object found: nothing, too much, or its bytes. */
export type StoredRead =
  | { readonly found: false }
  | { readonly found: true; readonly tooLarge: true }
  | { readonly found: true; readonly tooLarge: false; readonly bytes: Uint8Array };

export type SignedUpload = {
  readonly contentType: string;
  /** The exact size the upload must have; a different one is refused by the store. */
  readonly bytes: number;
  readonly expiresInSeconds: number;
};

export type SignedRead = {
  readonly contentType: string;
  /** `inline` for pictures and audio; `attachment` for anything a browser could open as a page. */
  readonly disposition: "inline" | "attachment";
  readonly expiresInSeconds: number;
};

export type FileStorage = {
  readonly put: (key: string, body: Uint8Array, contentType: string) => Promise<void>;
  /** Reads the whole object, stopping as soon as it is larger than `maxBytes`. */
  readonly read: (key: string, maxBytes: number) => Promise<StoredRead>;
  /** Removes the objects; a key with no object is not an error. */
  readonly remove: (keys: readonly string[]) => Promise<void>;
  /** An address the browser can PUT exactly this upload to, once, until it expires. */
  readonly signUpload: (key: string, upload: SignedUpload) => Promise<string>;
  /** An address the browser can read the object from, served as this type, until it expires. */
  readonly signRead: (key: string, read: SignedRead) => Promise<string>;
};
