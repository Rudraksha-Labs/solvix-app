import { randomUUID } from "node:crypto";

import sharp from "sharp";

import { freshTestDatabase } from "@tests/support/database";
import { fakeStorage, type FakeStorage } from "@tests/support/fake-storage";
import { AUDIO } from "@tests/support/file-fixtures";

import {
  attachFile,
  discardFile,
  fileBytes,
  fileFacts,
  fileStillKept,
  finishUpload,
  readAddress,
  releaseFile,
  requestUpload,
  contentDigest,
  fileDigests,
  filesWithDigest,
  storeStream,
  uploaderOrAdmin,
  type FileKind,
  type Uploader,
} from "./index";

/**
 * Ticket 16: private files (stories 164, 172 and 222; spec, Security). Behaviour through the
 * module's interface, against a real PostgreSQL, with the file store faked at its port.
 */

const database = freshTestDatabase();
const NOW = new Date("2026-12-03T06:00:00Z");
const text = (value: string): Uint8Array => new TextEncoder().encode(value);
const MB = 1024 * 1024;

const admin: Uploader = { userId: randomUUID(), role: "admin" };
const student: Uploader = { userId: randomUUID(), role: "student" };
const otherStudent: Uploader = { userId: randomUUID(), role: "student" };

async function picture(format: "png" | "jpeg" | "webp"): Promise<Uint8Array> {
  const base = sharp({ create: { width: 8, height: 6, channels: 3, background: "#7b5cff" } });
  return new Uint8Array(await base.toFormat(format).toBuffer());
}

const PDF = text(
  "%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[]/Count 0>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n",
);

async function* chunks(...parts: Uint8Array[]): AsyncGenerator<Uint8Array> {
  for (const part of parts) {
    await Promise.resolve();
    yield part;
  }
}

function contains(haystack: Uint8Array, needle: string): boolean {
  return Buffer.from(haystack).includes(Buffer.from(needle));
}

let store: FakeStorage;
beforeEach(() => {
  store = fakeStorage();
});

function store_(kind: FileKind, body: Uint8Array, uploader: Uploader = admin) {
  return storeStream(database().db, store.storage, {
    uploader,
    kind,
    stream: chunks(body),
    at: NOW,
  });
}

/** The browser's whole upload: ask, PUT, finish. */
async function upload(uploader: Uploader, kind: FileKind, body: Uint8Array, contentType: string) {
  const asked = await requestUpload(database().db, store.storage, {
    uploader,
    request: { kind, bytes: body.byteLength, contentType },
    at: NOW,
  });
  if (!asked.ok) throw new Error(asked.reason);
  expect(store.upload(asked.address.url, body, contentType)).toBe(true);
  return finishUpload(database().db, store.storage, { uploader, fileId: asked.fileId, at: NOW });
}

describe("asking for an upload address (story 222, 164, 172)", () => {
  it("gives an address on the store that takes exactly the declared upload, for ten minutes", async () => {
    const asked = await requestUpload(database().db, store.storage, {
      uploader: student,
      request: { kind: "proof", bytes: PDF.byteLength, contentType: "application/pdf" },
      at: NOW,
    });
    if (!asked.ok) throw new Error(asked.reason);
    expect(asked.address.url).toMatch(/^https:\/\/store\.test\//);
    expect(asked.address).toMatchObject({
      method: "PUT",
      contentType: "application/pdf",
      expiresAt: new Date(NOW.getTime() + 10 * 60 * 1000),
    });
    expect(store.upload(asked.address.url, PDF, "text/html")).toBe(false);
    expect(store.upload(asked.address.url, text("short"), "application/pdf")).toBe(false);
    store.advance(10 * 60 + 1);
    expect(store.upload(asked.address.url, PDF, "application/pdf")).toBe(false);
  });

  it.each([
    ["a Student, a Test's picture", student, "image", "image/png"],
    ["a Student, a recording", student, "audio", "audio/mpeg"],
    ["an Admin, a proof of payment", admin, "proof", "application/pdf"],
    ["an Admin, a support screenshot", admin, "screenshot", "image/png"],
  ] as const)("refuses %s", async (_case, uploader, kind, contentType) => {
    const asked = await requestUpload(database().db, store.storage, {
      uploader,
      request: { kind, bytes: 100, contentType },
      at: NOW,
    });
    expect(asked).toEqual({ ok: false, reason: "not_allowed" });
  });

  it.each([
    ["too large a file", { kind: "image", bytes: 2 * MB + 1, contentType: "image/png" }],
    ["a type the kind does not take", { kind: "image", bytes: 10, contentType: "image/svg+xml" }],
    ["an unknown field", { kind: "image", bytes: 10, contentType: "image/png", name: "x.png" }],
    ["a wrong type of size", { kind: "image", bytes: "10", contentType: "image/png" }],
  ])("refuses %s and stores nothing", async (_case, request) => {
    const asked = await requestUpload(database().db, store.storage, {
      uploader: admin,
      request,
      at: NOW,
    });
    expect(asked).toEqual({ ok: false, reason: "invalid" });
    expect(store.keys()).toEqual([]);
  });
});

describe("finishing an upload: the real content is checked", () => {
  it.each([
    ["a PNG picture", "image", "png", "image/png"],
    ["a JPG picture", "image", "jpeg", "image/jpeg"],
    ["a WebP picture", "image", "webp", "image/webp"],
  ] as const)("keeps %s, re-encoded", async (_case, kind, format, contentType) => {
    const finished = await upload(admin, kind, await picture(format), contentType);
    expect(finished).toMatchObject({
      ok: true,
      file: { kind, format, contentType, uploadedBy: admin.userId },
    });
  });

  it("keeps an MP3 and an M4A recording that can be played", async () => {
    const mp3 = await upload(admin, "audio", AUDIO.mp3, "audio/mpeg");
    const m4a = await upload(admin, "audio", AUDIO.m4a, "audio/mp4");
    const mp42 = await upload(admin, "audio", AUDIO.mp42, "audio/mp4");
    expect(mp3).toMatchObject({ ok: true, file: { format: "mp3" } });
    expect(m4a).toMatchObject({ ok: true, file: { format: "m4a" } });
    expect(mp42).toMatchObject({ ok: true, file: { format: "m4a" } });
  });

  it("keeps a proof of payment as a picture or a PDF, and a screenshot as a picture", async () => {
    const pdf = await upload(student, "proof", PDF, "application/pdf");
    const shot = await upload(student, "screenshot", await picture("jpeg"), "image/jpeg");
    expect(pdf).toMatchObject({ ok: true, file: { format: "pdf" } });
    expect(shot).toMatchObject({ ok: true, file: { format: "jpeg" } });
  });

  it("refuses a file whose content is not what it was declared as, and removes it", async () => {
    const html = text("<!doctype html><script>alert(1)</script>");
    const finished = await upload(student, "screenshot", html, "image/png");
    expect(finished).toEqual({ ok: false, reason: "wrong_type" });
    expect(store.keys()).toEqual([]);
  });

  it("refuses an upload that was never sent, then accepts it once it arrives", async () => {
    const body = await picture("png");
    const asked = await requestUpload(database().db, store.storage, {
      uploader: admin,
      request: { kind: "image", bytes: body.byteLength, contentType: "image/png" },
      at: NOW,
    });
    if (!asked.ok) throw new Error(asked.reason);
    const finish = () =>
      finishUpload(database().db, store.storage, {
        uploader: admin,
        fileId: asked.fileId,
        at: NOW,
      });
    expect(await finish()).toEqual({ ok: false, reason: "not_uploaded" });
    store.upload(asked.address.url, body, "image/png");
    expect(await finish()).toMatchObject({ ok: true, file: { format: "png" } });
    expect(await finish()).toEqual({ ok: false, reason: "not_found" });
  });

  it("keeps an upload once when it is finished twice at the same moment", async () => {
    const body = await picture("png");
    const asked = await requestUpload(database().db, store.storage, {
      uploader: admin,
      request: { kind: "image", bytes: body.byteLength, contentType: "image/png" },
      at: NOW,
    });
    if (!asked.ok) throw new Error(asked.reason);
    store.upload(asked.address.url, body, "image/png");
    const input = { uploader: admin, fileId: asked.fileId, at: NOW };
    const both = await Promise.all([
      finishUpload(database().db, store.storage, input),
      finishUpload(database().db, store.storage, input),
    ]);
    expect(both.filter((finished) => finished.ok)).toHaveLength(1);
    expect(store.keys().filter((key) => key.startsWith("files/"))).toHaveLength(1);
  });

  it("answers not found to anyone but the uploader, and for an unknown or malformed id", async () => {
    const asked = await requestUpload(database().db, store.storage, {
      uploader: student,
      request: { kind: "proof", bytes: PDF.byteLength, contentType: "application/pdf" },
      at: NOW,
    });
    if (!asked.ok) throw new Error(asked.reason);
    store.upload(asked.address.url, PDF, "application/pdf");
    const finish = (uploader: Uploader, fileId: string) =>
      finishUpload(database().db, store.storage, { uploader, fileId, at: NOW });
    expect(await finish(otherStudent, asked.fileId)).toEqual({ ok: false, reason: "not_found" });
    expect(await finish(admin, asked.fileId)).toEqual({ ok: false, reason: "not_found" });
    expect(await finish(student, randomUUID())).toEqual({ ok: false, reason: "not_found" });
    expect(await finish(student, "'; DROP TABLE files; --")).toEqual({
      ok: false,
      reason: "not_found",
    });
  });

  it("stores the kept file under a new random name, never the upload's own address", async () => {
    const finished = await upload(admin, "image", await picture("png"), "image/png");
    if (!finished.ok) throw new Error(finished.reason);
    expect(store.keys()).toHaveLength(1);
    expect(store.keys()[0]).toMatch(/^files\/[0-9a-f-]{36}$/);
  });
});

describe("pictures are re-encoded and audio must be playable", () => {
  it("drops anything hidden in a picture: text chunks and bytes after its end", async () => {
    const tagged = await sharp(await picture("png"))
      .withExif({ IFD0: { ImageDescription: "secret-exif-text" } })
      .png()
      .toBuffer();
    const hidden = Buffer.concat([tagged, Buffer.from("<script>alert('after the end')</script>")]);
    const kept = await store_("image", new Uint8Array(hidden));
    if (!kept.ok) throw new Error(kept.reason);
    const bytes = store.bytesOf(store.keys()[0] ?? "");
    if (bytes === undefined) throw new Error("nothing stored");
    expect(contains(bytes, "secret-exif-text")).toBe(false);
    expect(contains(bytes, "<script>")).toBe(false);
    expect((await sharp(bytes).metadata()).format).toBe("png");
  });

  it("refuses a PDF that is cut short", async () => {
    const cut = PDF.slice(0, 30);
    expect(await store_("proof", cut, student)).toEqual({ ok: false, reason: "damaged" });
  });

  it("refuses a picture that is damaged", async () => {
    const png = await picture("png");
    const broken = new Uint8Array([...png.slice(0, 40), ...new Uint8Array(200)]);
    expect(await store_("image", broken)).toEqual({ ok: false, reason: "damaged" });
  });

  it.each([
    ["an MP3 with no sound in it", text("ID3\u0004\u0000\u0000\u0000\u0000\u0000\u0000")],
    ["an M4A cut short", AUDIO.m4a.slice(0, 40)],
  ])("refuses %s", async (_case, body) => {
    const kept = await store_("audio", body);
    expect(kept.ok).toBe(false);
  });

  it.each([
    ["an SVG picture", "image", text('<svg xmlns="http://www.w3.org/2000/svg"><script/></svg>')],
    ["HTML as a recording", "audio", text("<html><body>hi</body></html>")],
    ["a PDF as a Test's picture", "image", PDF],
    ["an MP3 as a screenshot", "screenshot", AUDIO.mp3],
    ["a program", "proof", text("MZ\u0090\u0000\u0003\u0000\u0000\u0000")],
    ["an empty file", "proof", new Uint8Array(0)],
  ] as const)("refuses %s by its content", async (_case, kind, body) => {
    expect(
      await store_(kind, body, kind === "proof" || kind === "screenshot" ? student : admin),
    ).toEqual({ ok: false, reason: "wrong_type" });
    expect(store.keys()).toEqual([]);
  });
});

describe("storing a stream from the server (imports, ticket 17)", () => {
  it("stops at once when a stream passes the kind's limit", async () => {
    let read = 0;
    async function* endless(): AsyncGenerator<Uint8Array> {
      for (;;) {
        read += 1;
        await Promise.resolve();
        yield new Uint8Array(MB);
      }
    }
    const kept = await storeStream(database().db, store.storage, {
      uploader: admin,
      kind: "image",
      stream: endless(),
      at: NOW,
    });
    expect(kept).toEqual({ ok: false, reason: "too_large" });
    expect(read).toBe(3);
    expect(store.keys()).toEqual([]);
  });

  it("keeps a stream in pieces as one file", async () => {
    const mp3 = AUDIO.mp3;
    const kept = await storeStream(database().db, store.storage, {
      uploader: admin,
      kind: "audio",
      stream: chunks(mp3.slice(0, 500), mp3.slice(500)),
      at: NOW,
    });
    expect(kept).toMatchObject({ ok: true, file: { format: "mp3" } });
    expect(store.bytesOf(store.keys()[0] ?? "")).toEqual(mp3);
  });

  it("is for the kinds the uploader may store", async () => {
    expect(await store_("proof", PDF, admin)).toEqual({ ok: false, reason: "not_allowed" });
  });
});

describe("reading a file back (stories 164 and 172)", () => {
  async function proofOf(uploader: Uploader) {
    const kept = await upload(uploader, "proof", PDF, "application/pdf");
    if (!kept.ok) throw new Error(kept.reason);
    return kept.file.id;
  }

  it("gives the uploader and any Admin a short-lived address on the store", async () => {
    const fileId = await proofOf(student);
    for (const reader of [student, admin]) {
      const address = await readAddress(database().db, store.storage, {
        fileId,
        at: NOW,
        mayRead: uploaderOrAdmin(reader),
      });
      expect(address?.url).toMatch(/^https:\/\/store\.test\/read\/files\//);
      expect(address).toMatchObject({
        expiresAt: new Date(NOW.getTime() + 5 * 60 * 1000),
      });
    }
  });

  it("refuses another Student, an unknown file and a malformed id alike", async () => {
    const fileId = await proofOf(student);
    const read = (id: string, reader: Uploader) =>
      readAddress(database().db, store.storage, {
        fileId: id,
        at: NOW,
        mayRead: uploaderOrAdmin(reader),
      });
    expect(await read(fileId, otherStudent)).toBeNull();
    expect(await read(randomUUID(), student)).toBeNull();
    expect(await read("../../etc/passwd", admin)).toBeNull();
  });

  it("asks the caller's check with the file's facts and refuses when it says no", async () => {
    const fileId = await proofOf(student);
    const seen: unknown[] = [];
    const address = await readAddress(database().db, store.storage, {
      fileId,
      at: NOW,
      mayRead: (file) => {
        seen.push(file);
        return false;
      },
    });
    expect(address).toBeNull();
    expect(seen).toEqual([
      expect.objectContaining({ id: fileId, kind: "proof", uploadedBy: student.userId }),
    ]);
  });

  it("never gives a read address for an upload not yet checked", async () => {
    const asked = await requestUpload(database().db, store.storage, {
      uploader: student,
      request: { kind: "proof", bytes: PDF.byteLength, contentType: "application/pdf" },
      at: NOW,
    });
    if (!asked.ok) throw new Error(asked.reason);
    store.upload(asked.address.url, PDF, "application/pdf");
    const address = await readAddress(database().db, store.storage, {
      fileId: asked.fileId,
      at: NOW,
      mayRead: () => true,
    });
    expect(address).toBeNull();
  });

  async function readUrl(fileId: string): Promise<URL> {
    const address = await readAddress(database().db, store.storage, {
      fileId,
      at: NOW,
      mayRead: () => true,
    });
    return new URL(address?.url ?? "https://none.test");
  }

  it("serves a PDF as a download, as a PDF", async () => {
    const url = await readUrl(await proofOf(student));
    expect(url.searchParams.get("type")).toBe("application/pdf");
    expect(url.searchParams.get("disposition")).toBe("attachment");
  });

  it("serves a picture inline, as its own type, for five minutes", async () => {
    const shot = await upload(student, "screenshot", await picture("png"), "image/png");
    if (!shot.ok) throw new Error(shot.reason);
    const url = await readUrl(shot.file.id);
    expect(url.searchParams.get("type")).toBe("image/png");
    expect(url.searchParams.get("disposition")).toBe("inline");
    expect(url.searchParams.get("expires")).toBe("300");
  });

  it("serves a recording inline for an hour, as it plays through a whole Listening test", async () => {
    const audio = await upload(admin, "audio", AUDIO.mp3, "audio/mpeg");
    if (!audio.ok) throw new Error(audio.reason);
    const url = await readUrl(audio.file.id);
    expect(url.searchParams.get("type")).toBe("audio/mpeg");
    expect(url.searchParams.get("expires")).toBe("3600");
  });

  it("serves a picture for as long as the caller asks, at most an hour (payment pictures)", async () => {
    const kept = await upload(admin, "image", await picture("png"), "image/png");
    if (!kept.ok) throw new Error(kept.reason);
    const address = (seconds: number) =>
      readAddress(database().db, store.storage, {
        fileId: kept.file.id,
        at: NOW,
        mayRead: () => true,
        seconds,
      });
    expect(await address(3600)).toMatchObject({
      expiresAt: new Date(NOW.getTime() + 60 * 60 * 1000),
    });
    const capped = await address(86_400);
    expect(new URL(capped?.url ?? "x:").searchParams.get("expires")).toBe("3600");
  });
});

describe("attaching a file to what it belongs to", () => {
  it("marks a kept file attached, and its facts say so", async () => {
    const kept = await upload(student, "screenshot", await picture("webp"), "image/webp");
    if (!kept.ok) throw new Error(kept.reason);
    expect(kept.file.attached).toBe(false);
    expect(await attachFile(database().db, kept.file.id, NOW)).toBe(true);
    expect(await fileFacts(database().db, kept.file.id)).toEqual(
      expect.objectContaining({ attached: true, kind: "screenshot", format: "webp" }),
    );
  });

  it("refuses to attach an unknown, malformed or unchecked file", async () => {
    const asked = await requestUpload(database().db, store.storage, {
      uploader: student,
      request: { kind: "proof", bytes: PDF.byteLength, contentType: "application/pdf" },
      at: NOW,
    });
    if (!asked.ok) throw new Error(asked.reason);
    expect(await attachFile(database().db, asked.fileId, NOW)).toBe(false);
    expect(await attachFile(database().db, randomUUID(), NOW)).toBe(false);
    expect(await attachFile(database().db, "not-an-id", NOW)).toBe(false);
    expect(await fileFacts(database().db, asked.fileId)).toBeNull();
    expect(await fileFacts(database().db, "not-an-id")).toBeNull();
  });
});

describe("discarding a file nobody uses (an import that keeps nothing, ticket 17)", () => {
  it("removes a kept file that was never attached, and refuses an attached or unknown one", async () => {
    const first = await store_("audio", AUDIO.mp3);
    const second = await store_("audio", AUDIO.mp3);
    if (!first.ok || !second.ok) throw new Error("not kept");
    expect(await attachFile(database().db, second.file.id, NOW)).toBe(true);
    expect(await discardFile(database().db, store.storage, first.file.id)).toBe(true);
    expect(await fileFacts(database().db, first.file.id)).toBeNull();
    expect(store.keys()).toHaveLength(1);
    expect(await discardFile(database().db, store.storage, second.file.id)).toBe(false);
    expect(await discardFile(database().db, store.storage, randomUUID())).toBe(false);
    expect(store.keys()).toHaveLength(1);
  });
});

describe("a kept file's bytes, for a module that sends it itself (a Test's download, ticket 18)", () => {
  it("gives the kept bytes, and nothing for a file unknown, waiting or larger than asked", async () => {
    const kept = await store_("audio", AUDIO.mp3);
    if (!kept.ok) throw new Error("not kept");
    const bytes = await fileBytes(database().db, store.storage, kept.file.id, 50 * MB);
    expect(bytes).toEqual(AUDIO.mp3);
    expect(await fileBytes(database().db, store.storage, kept.file.id, 10)).toBeNull();
    expect(await fileBytes(database().db, store.storage, randomUUID(), MB)).toBeNull();
    expect(await fileBytes(database().db, store.storage, "not-an-id", MB)).toBeNull();
    const asked = await requestUpload(database().db, store.storage, {
      uploader: admin,
      request: { kind: "audio", bytes: AUDIO.mp3.byteLength, contentType: "audio/mpeg" },
      at: NOW,
    });
    if (!asked.ok) throw new Error(asked.reason);
    expect(await fileBytes(database().db, store.storage, asked.fileId, MB)).toBeNull();
  });
});

describe("releasing a file its owner no longer needs (a deleted Test, ticket 18)", () => {
  it("removes the object and its record, attached or not; an unknown one is refused", async () => {
    const kept = await store_("audio", AUDIO.mp3);
    if (!kept.ok) throw new Error("not kept");
    expect(await attachFile(database().db, kept.file.id, NOW)).toBe(true);
    const before = store.keys().length;
    expect(await releaseFile(database().db, store.storage, kept.file.id)).toBe(true);
    expect(await fileFacts(database().db, kept.file.id)).toBeNull();
    expect(store.keys()).toHaveLength(before - 1);
    expect(await releaseFile(database().db, store.storage, kept.file.id)).toBe(false);
    expect(await releaseFile(database().db, store.storage, "not-an-id")).toBe(false);
  });
});

describe("whether a kept file is still in the store (ticket 26)", () => {
  it("says yes while it is there, no once it is gone or unknown, and nothing when the store is down", async () => {
    const kept = await store_("audio", AUDIO.mp3);
    if (!kept.ok) throw new Error("not kept");
    const still = (id: string) => fileStillKept(database().db, store.storage, id);
    expect(await still(kept.file.id)).toBe(true);
    store.failReads(true);
    expect(await still(kept.file.id)).toBeNull();
    store.failReads(false);
    store.lose(store.keys()[0] ?? "");
    expect(await still(kept.file.id)).toBe(false);
    expect(await still(randomUUID())).toBe(false);
    expect(await still("not-an-id")).toBe(false);
  });
});

// Ticket 03 (decision 204; spec "No repeats"): an audio file is known by its content, so a
// recording kept twice under two random names is still one recording.
describe("a file's content digest", () => {
  it("is the same for the same bytes, kept twice, and found by its digest", async () => {
    const one = await store_("audio", AUDIO.mp3);
    const two = await upload(admin, "audio", AUDIO.mp3, "audio/mpeg");
    const other = await store_("audio", AUDIO.m4a);
    if (!one.ok || !two.ok || !other.ok) throw new Error("not kept");
    const digest = contentDigest(AUDIO.mp3);
    expect(digest).toMatch(/^[0-9a-f]{64}$/);
    expect(await fileDigests(database().db, [one.file.id, two.file.id, other.file.id])).toEqual(
      new Map([
        [one.file.id, digest],
        [two.file.id, digest],
        [other.file.id, contentDigest(AUDIO.m4a)],
      ]),
    );
    // Other tests in this database keep the same fixture too.
    const same = await filesWithDigest(database().db, digest);
    expect(same).toEqual(expect.arrayContaining([one.file.id, two.file.id]));
    expect(same).not.toContain(other.file.id);
  });

  it("finds nothing for a digest no file has, or for no files", async () => {
    expect(await filesWithDigest(database().db, contentDigest(text("nothing")))).toEqual([]);
    expect((await fileDigests(database().db, [])).size).toBe(0);
  });
});
