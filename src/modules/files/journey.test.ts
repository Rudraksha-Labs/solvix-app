import { randomUUID } from "node:crypto";

import sharp from "sharp";

import { getEnv } from "@/lib/env";
import { freshTestDatabase } from "@tests/support/database";
import { testBucket } from "@tests/support/storage-bucket";

import {
  finishUpload,
  readAddress,
  requestUpload,
  s3Storage,
  uploaderOrAdmin,
  type Uploader,
} from "./index";

/**
 * Ticket 16, the whole way through the real store (MinIO standing in for R2): a Student uploads a
 * screenshot straight to the store, the server checks and re-encodes it, and only that Student
 * and an Admin can read it back, from the store and never from the application.
 */

const database = freshTestDatabase();
const env = getEnv();
const config = testBucket("solvix-journey");
const storage = s3Storage(config);
const NOW = new Date();
const student: Uploader = { userId: randomUUID(), role: "student" };
const admin: Uploader = { userId: randomUUID(), role: "admin" };
const otherStudent: Uploader = { userId: randomUUID(), role: "student" };

async function screenshotWithSomethingHidden(): Promise<Buffer> {
  const png = await sharp({ create: { width: 4, height: 4, channels: 3, background: "#fff" } })
    .png()
    .toBuffer();
  return Buffer.concat([png, Buffer.from("<script>alert('hidden')</script>")]);
}

async function uploaded(): Promise<string> {
  const body = await screenshotWithSomethingHidden();
  const asked = await requestUpload(database().db, storage, {
    uploader: student,
    request: { kind: "screenshot", bytes: body.byteLength, contentType: "image/png" },
    at: NOW,
  });
  if (!asked.ok) throw new Error(asked.reason);
  const put = await fetch(asked.address.url, {
    method: "PUT",
    body: Uint8Array.from(body),
    headers: { "content-type": asked.address.contentType },
  });
  expect(put.ok).toBe(true);
  const finished = await finishUpload(database().db, storage, {
    uploader: student,
    fileId: asked.fileId,
    at: NOW,
  });
  if (!finished.ok) throw new Error(finished.reason);
  return finished.file.id;
}

async function expectCleanPicture(response: Response): Promise<void> {
  expect(response.headers.get("content-type")).toBe("image/png");
  const kept = Buffer.from(await response.arrayBuffer());
  expect(kept.includes("<script>")).toBe(false);
  expect((await sharp(kept).metadata()).width).toBe(4);
}

describe("a support screenshot through the real store", () => {
  it("is kept re-encoded and read back only by its Student and an Admin, from the store", async () => {
    const fileId = await uploaded();
    const readBy = (reader: Uploader) =>
      readAddress(database().db, storage, { fileId, at: NOW, mayRead: uploaderOrAdmin(reader) });
    expect(await readBy(otherStudent)).toBeNull();
    for (const reader of [student, admin]) {
      const address = await readBy(reader);
      if (address === null) throw new Error("refused");
      expect(new URL(address.url).origin).toBe(new URL(env.STORAGE_ENDPOINT).origin);
      expect(new URL(address.url).origin).not.toBe(new URL(env.APP_URL).origin);
      await expectCleanPicture(await fetch(address.url));
    }
  });
});
