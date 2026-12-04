import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

/**
 * A secret sealed for storage (ticket 30; ADR 0006; story 246): AES-256-GCM with the sealing key
 * from the deploy values (`SETTINGS_ENCRYPTION_KEY`), a fresh nonce each time, and its tag, so a
 * changed or foreign value never opens. Stored as `v1.<nonce>.<tag>.<body>` in base64url.
 */

const VERSION = "v1";
const ALGORITHM = "aes-256-gcm";
const NONCE_BYTES = 12;
const KEY_BYTES = 32;

/** The only error opening throws; it never carries the secret or the stored value. */
export class SealedSecretError extends Error {
  constructor() {
    super("The stored secret cannot be opened.");
    this.name = "SealedSecretError";
  }
}

export function sealSecret(plain: string, key: Buffer): string {
  const nonce = randomBytes(NONCE_BYTES);
  const cipher = createCipheriv(ALGORITHM, key, nonce);
  const body = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const parts = [nonce, cipher.getAuthTag(), body].map((part) => part.toString("base64url"));
  return [VERSION, ...parts].join(".");
}

function decipher(parts: readonly string[], key: Buffer): string {
  const [nonce, tag, body] = parts.map((part) => Buffer.from(part, "base64url"));
  if (nonce === undefined || tag === undefined || body === undefined) throw new SealedSecretError();
  const opener = createDecipheriv(ALGORITHM, key, nonce);
  opener.setAuthTag(tag);
  return Buffer.concat([opener.update(body), opener.final()]).toString("utf8");
}

export function openSecret(sealed: string, key: Buffer): string {
  const [version, ...parts] = sealed.split(".");
  if (version !== VERSION || parts.length !== 3) throw new SealedSecretError();
  try {
    return decipher(parts, key);
  } catch {
    throw new SealedSecretError();
  }
}

/** The sealing key from its deploy value (base64 of 32 bytes), or null when none is given. */
export function sealingKey(base64: string | undefined): Buffer | null {
  if (base64 === undefined) return null;
  const key = Buffer.from(base64, "base64");
  return key.length === KEY_BYTES ? key : null;
}
