import { randomUUID } from "node:crypto";

import sharp from "sharp";

import { freshTestDatabase } from "@tests/support/database";
import { fakeStorage, type FakeStorage } from "@tests/support/fake-storage";
import { memoryLogger } from "@tests/support/memory-logger";

import {
  attachFile,
  fileFacts,
  requestUpload,
  storeStream,
  UNATTACHED_FILES_CRON,
  unattachedFilesJob,
  type Uploader,
} from "./index";

/** Ticket 16: an upload that was never attached to anything is removed after a day, by a job. */

const database = freshTestDatabase();
const CORRELATION_ID = "5a0c1d2e-3f40-4a5b-8c6d-7e8f9a0b1c2d";
const envelope = { correlationId: CORRELATION_ID, data: {} };
const HOUR = 60 * 60 * 1000;
const START = new Date("2026-12-03T06:00:00Z");
const hours = (n: number): Date => new Date(START.getTime() + n * HOUR);
const admin: Uploader = { userId: randomUUID(), role: "admin" };

async function* once(bytes: Uint8Array): AsyncGenerator<Uint8Array> {
  await Promise.resolve();
  yield bytes;
}

async function keptPicture(store: FakeStorage, at: Date): Promise<string> {
  const png = await sharp({ create: { width: 2, height: 2, channels: 3, background: "#000" } })
    .png()
    .toBuffer();
  const kept = await storeStream(database().db, store.storage, {
    uploader: admin,
    kind: "image",
    stream: once(new Uint8Array(png)),
    at,
  });
  if (!kept.ok) throw new Error(kept.reason);
  return kept.file.id;
}

describe("removing uploads never attached", () => {
  it("runs every hour", () => {
    expect(UNATTACHED_FILES_CRON).toBe("23 * * * *");
  });

  /** Three kept pictures (one attached, one recent) and an upload never finished. */
  async function fourObjects(store: FakeStorage) {
    const files = {
      forgotten: await keptPicture(store, hours(0)),
      attached: await keptPicture(store, hours(0)),
      recent: await keptPicture(store, hours(20)),
    };
    await attachFile(database().db, files.attached, hours(1));
    const asked = await requestUpload(database().db, store.storage, {
      uploader: admin,
      request: { kind: "image", bytes: 3, contentType: "image/png" },
      at: hours(0),
    });
    if (!asked.ok) throw new Error(asked.reason);
    store.upload(asked.address.url, new Uint8Array([1, 2, 3]), "image/png");
    return files;
  }

  it("removes a file and an upload left a day unattached, and keeps the rest", async () => {
    const store = fakeStorage();
    const files = await fourObjects(store);
    expect(store.keys()).toHaveLength(4);
    const memory = memoryLogger();
    await unattachedFilesJob({
      db: database().db,
      storage: store.storage,
      now: () => hours(24),
    }).handle(envelope, memory.logger);
    expect(await fileFacts(database().db, files.forgotten)).toBeNull();
    expect(await fileFacts(database().db, files.attached)).not.toBeNull();
    expect(await fileFacts(database().db, files.recent)).not.toBeNull();
    expect(store.keys()).toHaveLength(2);
    expect(memory.lines()).toContainEqual(
      expect.objectContaining({
        message: "unattached files removed",
        removed: 2,
        correlation_id: CORRELATION_ID,
      }),
    );
  });

  it("keeps the records when the store cannot be reached, so the next run tries again", async () => {
    const store = fakeStorage();
    const forgotten = await keptPicture(store, hours(0));
    const job = unattachedFilesJob({
      db: database().db,
      storage: store.storage,
      now: () => hours(48),
    });
    store.failRemovals(1);
    await expect(job.handle(envelope, memoryLogger().logger)).rejects.toThrow();
    expect(await fileFacts(database().db, forgotten)).not.toBeNull();
    await job.handle(envelope, memoryLogger().logger);
    expect(await fileFacts(database().db, forgotten)).toBeNull();
    expect(store.keys()).toEqual([]);
  });
});
