import { randomBytes } from "node:crypto";

import { openSecret, sealingKey, sealSecret, SealedSecretError } from "./sealed";

// Ticket 30 (story 246; ADR 0006): an API key is encrypted with a key from the deploy values
// before it is stored, and opened only on the server when the AI Provider is asked.

const KEY = randomBytes(32);
const API_KEY = "sk-test-0123456789abcdefWXYZ";

describe("sealing a secret", () => {
  it("opens again with the same key", () => {
    expect(openSecret(sealSecret(API_KEY, KEY), KEY)).toBe(API_KEY);
  });

  it("never holds the secret in plain text, and differs each time", () => {
    const sealed = sealSecret(API_KEY, KEY);
    expect(sealed).not.toContain(API_KEY);
    expect(sealed).not.toContain("WXYZ");
    expect(sealSecret(API_KEY, KEY)).not.toBe(sealed);
  });

  it("refuses to open with another key, or when changed, without saying the secret", () => {
    const sealed = sealSecret(API_KEY, KEY);
    expect(() => openSecret(sealed, randomBytes(32))).toThrow(SealedSecretError);
    const parts = sealed.split(".");
    const body = parts[3] ?? "";
    const flipped = [...parts.slice(0, 3), `${body.startsWith("A") ? "B" : "A"}${body.slice(1)}`];
    expect(() => openSecret(flipped.join("."), KEY)).toThrow(SealedSecretError);
    expect(() => openSecret("not sealed", KEY)).toThrow("The stored secret cannot be opened.");
  });
});

describe("the sealing key from the deploy values", () => {
  it("is 32 bytes given as base64", () => {
    expect(sealingKey(KEY.toString("base64"))?.equals(KEY)).toBe(true);
  });

  it("is missing when not given", () => {
    expect(sealingKey(undefined)).toBeNull();
  });
});
