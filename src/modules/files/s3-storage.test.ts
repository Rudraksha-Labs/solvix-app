import { getEnv } from "@/lib/env";
import { testBucket } from "@tests/support/storage-bucket";

import { fileStorage } from "./default-storage";
import { ensureBucket, s3Storage } from "./s3-storage";

/**
 * Ticket 16: the store's real adapter, against MinIO standing in for Cloudflare R2 (the same S3
 * API). Each run uses a bucket of its own, removed afterwards.
 */

const env = getEnv();
const config = testBucket("solvix-test");
const storage = s3Storage(config);
const bytes = (value: string): Uint8Array => new TextEncoder().encode(value);

describe("the S3-compatible store (R2 in production, MinIO here)", () => {
  it("keeps, reads and removes an object", async () => {
    await storage.put("files/a", bytes("hello"), "text/plain");
    expect(await storage.read("files/a", 100)).toEqual({
      found: true,
      tooLarge: false,
      bytes: bytes("hello"),
    });
    expect(await storage.read("files/a", 4)).toEqual({ found: true, tooLarge: true });
    // Ticket 26 asks whether a file is still there by reading at most one byte.
    expect(await storage.read("files/a", 0)).toEqual({ found: true, tooLarge: true });
    await storage.remove(["files/a", "files/never-there"]);
    await storage.remove([]);
    expect(await storage.read("files/a", 100)).toEqual({ found: false });
    expect(await storage.read("files/a", 0)).toEqual({ found: false });
  });

  it("reads an empty object as empty", async () => {
    await storage.put("files/empty", new Uint8Array(0), "image/png");
    expect(await storage.read("files/empty", 10)).toEqual({
      found: true,
      tooLarge: false,
      bytes: new Uint8Array(0),
    });
  });

  it('fails loudly, never as "not found", when the store refuses or cannot be reached', async () => {
    const wrongKeys = s3Storage({ ...config, secretAccessKey: "not-the-right-secret" });
    await expect(wrongKeys.read("files/a", 10)).rejects.toThrow();
    const unreachable = s3Storage({ ...config, endpoint: "http://127.0.0.1:1" });
    await expect(unreachable.read("files/a", 10)).rejects.toThrow();
  });

  it("is one store for the whole process, from its checked environment", () => {
    expect(fileStorage()).toBe(fileStorage());
  });

  it("is made ready once, and again without harm", async () => {
    await expect(ensureBucket(config)).resolves.toBe("ready");
  });

  it("takes an upload only as signed: the type and the exact size", async () => {
    const body = bytes("%PDF-1.4 test");
    const url = await storage.signUpload("incoming/u1", {
      contentType: "application/pdf",
      bytes: body.byteLength,
      expiresInSeconds: 60,
    });
    expect(new URL(url).origin).toBe(new URL(env.STORAGE_ENDPOINT).origin);
    const put = (payload: Uint8Array, type: string) =>
      fetch(url, { method: "PUT", body: Buffer.from(payload), headers: { "content-type": type } });
    expect((await put(body, "text/html")).ok).toBe(false);
    expect((await put(bytes("%PDF-1.4 test, but longer"), "application/pdf")).ok).toBe(false);
    expect((await storage.read("incoming/u1", 100)).found).toBe(false);
    expect((await put(body, "application/pdf")).ok).toBe(true);
    expect(await storage.read("incoming/u1", 100)).toEqual({
      found: true,
      tooLarge: false,
      bytes: body,
    });
  });

  it("reads through a signed address on the store, never the application, as the type asked", async () => {
    await storage.put(
      "files/r1",
      bytes("<html><script>alert(1)</script></html>"),
      "application/pdf",
    );
    const url = await storage.signRead("files/r1", {
      contentType: "application/pdf",
      disposition: "attachment",
      expiresInSeconds: 60,
    });
    expect(new URL(url).origin).not.toBe(new URL(env.APP_URL).origin);
    const response = await fetch(url);
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("application/pdf");
    expect(response.headers.get("content-disposition")).toBe("attachment");
    const unsigned = await fetch(`${env.STORAGE_ENDPOINT}/${config.bucket}/files/r1`);
    expect(unsigned.status).toBe(403);
  });

  it("stops working once the address has expired", async () => {
    await storage.put("files/e1", bytes("x"), "image/png");
    const url = await storage.signRead("files/e1", {
      contentType: "image/png",
      disposition: "inline",
      expiresInSeconds: 1,
    });
    await new Promise((resolve) => setTimeout(resolve, 2100));
    expect((await fetch(url)).status).toBe(403);
  });
});
