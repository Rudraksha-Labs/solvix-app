import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";
import sharp from "sharp";

import { adminActionsAbout } from "@/lib/admin-actions";
import { listZip } from "@/lib/zip/read";
import { zipFiles, type ZipFile } from "@/lib/zip";
import { freshTestDatabase } from "@tests/support/database";
import { fakeStorage, type FakeStorage } from "@tests/support/fake-storage";
import { checkZip, formatFolders } from "@tests/support/format-checker";
import { memoryLogger } from "@tests/support/memory-logger";

import type { Uploader } from "@/modules/files";
import { testFileSchema, type TestFile } from "@/lib/test-format";
import { listNotifications } from "@/modules/notifications";

import {
  addMissingFile,
  copyTest,
  deleteTest,
  exportTest,
  hideTest,
  importTests,
  listTests,
  NEW_TESTS_MAIL,
  newTestsMailJob,
  publishedTest,
  publishTest,
  readNewTestsNews,
  saveTestContent,
  startVersion,
  testForAdmin,
  testVersion,
} from "./index";
import { playingVideos } from "@tests/support/videos";

/**
 * Ticket 18: publishing, hiding and versions (stories 209, 210 and 226 to 231). Through the
 * module's interface, against a real PostgreSQL, with the file store faked at its port.
 */

const database = freshTestDatabase();
const NOW = new Date("2026-12-03T06:00:00Z");
const LATER = new Date("2026-12-04T06:00:00Z");
const EXAMPLES = formatFolders("examples");

const READING = "reading-express-rooftop-gardens";
const WRITING = "writing-module-academic-writing-1";
const LISTENING = "listening-express-joining-the-library";

let store: FakeStorage;
let admin: Uploader;

async function person(role: "student" | "admin", active = true): Promise<string> {
  const { rows } = await database().db.execute<{ id: string }>(
    sql`INSERT INTO users (name, email, role, active, created_at, updated_at)
        VALUES ('Someone', ${`${randomUUID()}@example.com`}, ${role}, ${active}, now(), now())
        RETURNING id`,
  );
  const id = rows[0]?.id;
  if (id === undefined) throw new Error("no user");
  return id;
}

beforeEach(async () => {
  store = fakeStorage();
  await database().db.execute(
    sql`truncate tests, test_imports, files, notifications, admin_actions, users cascade`,
  );
  admin = { userId: await person("admin"), role: "admin" };
});

function namesIn(zip: Uint8Array): string[] {
  const listing = listZip(zip, { maxFiles: 300, maxUnpacked: 500 * 1024 * 1024 });
  return listing.ok ? listing.entries.map((entry) => entry.name) : [];
}

function folderFiles(name: string): Readonly<Record<string, Uint8Array>> {
  const found = EXAMPLES.find((folder) => folder.name === name);
  if (found === undefined) throw new Error(`no example ${name}`);
  return found.files;
}

function testJsonOf(name: string): Record<string, unknown> {
  const parsed: unknown = JSON.parse(new TextDecoder().decode(folderFiles(name)["test.json"]));
  if (typeof parsed !== "object" || parsed === null) throw new Error("not an object");
  return { ...parsed };
}

type WritingTask = Extract<TestFile, { module: "writing" }>["writing"]["tasks"][number];

/** The Writing example with its tasks changed (and its title, when given). */
function writingWith(
  change: (tasks: readonly WritingTask[]) => WritingTask[],
  title?: string,
): TestFile {
  const test = testFileSchema.parse(testJsonOf(WRITING));
  if (test.module !== "writing") throw new Error("not writing");
  return { ...test, title: title ?? test.title, writing: { tasks: change(test.writing.tasks) } };
}

/** The first task naming another picture. */
const renamedImage =
  (image: string) =>
  (tasks: readonly WritingTask[]): WritingTask[] =>
    tasks.map((task, index) => (index === 0 ? { ...task, image } : task));

async function imported(name: string): Promise<string> {
  const files: ZipFile[] = Object.entries(folderFiles(name)).map(([file, bytes]) => ({
    name: `${name}/${file}`,
    bytes,
  }));
  const report = await importTests(database().db, store.storage, {
    admin,
    zip: zipFiles(files),
    sourceName: `${name}.zip`,
    checkVideo: playingVideos,
    at: NOW,
  });
  const testId = report.tests[0]?.testId;
  if (typeof testId !== "string") throw new Error("not imported");
  return testId;
}

const by = (testId: string, at = NOW) => ({ adminId: admin.userId, testId, at });

async function published(name: string): Promise<string> {
  const testId = await imported(name);
  const result = await publishTest(database().db, by(testId));
  if (!result.ok) throw new Error("not published");
  return testId;
}

function save(testId: string, content: unknown) {
  return saveTestContent(database().db, { ...by(testId), content });
}

const retitled = (title: string) => ({ ...testJsonOf(READING), title });

/** Every reason a publishing was refused, as one text. */
function reasons(result: Awaited<ReturnType<typeof publishTest>>): string {
  return !result.ok && "problems" in result ? result.problems.join() : "";
}

async function* pngStream(): AsyncGenerator<Uint8Array> {
  const made = sharp({ create: { width: 8, height: 6, channels: 3, background: "#7b5cff" } });
  yield new Uint8Array(await made.png().toBuffer());
}

async function stateOf(testId: string): Promise<string | undefined> {
  return (await testForAdmin(database().db, testId))?.state;
}

describe("publishing (story 226; README section 11)", () => {
  it("publishes a complete Draft, and Students can start it", async () => {
    const testId = await imported(READING);
    expect(await startVersion(database().db, testId)).toBeNull();
    expect(await publishTest(database().db, by(testId))).toEqual({ ok: true, announced: true });
    expect(await stateOf(testId)).toBe("published");
    expect(await startVersion(database().db, testId)).not.toBeNull();
  });

  it("refuses an incomplete Test with every reason, and it stays a Draft", async () => {
    const testId = await imported(LISTENING);
    const result = await publishTest(database().db, by(testId));
    expect(result).toEqual({
      ok: false,
      reason: "incomplete",
      problems: [expect.stringContaining("these files are missing: ")],
    });
    expect(await stateOf(testId)).toBe("draft");
  });

  it("refuses a Module Test without its parts, and one using a later Release", async () => {
    const short = await imported(WRITING);
    await save(
      short,
      writingWith((tasks) => tasks.slice(1)),
    );
    expect(reasons(await publishTest(database().db, by(short)))).toContain(
      "a Writing Module Test has 2 tasks (this has 1)",
    );
    const later = await imported("speaking-module-hometown-and-travel");
    expect(reasons(await publishTest(database().db, by(later)))).toContain("Speaking (Release 2)");
  });

  it("answers not found for an unknown Test, and already published for a published one", async () => {
    expect(await publishTest(database().db, by(randomUUID()))).toEqual({
      ok: false,
      reason: "not_found",
    });
    expect(await publishTest(database().db, by("not-an-id"))).toEqual({
      ok: false,
      reason: "not_found",
    });
    const testId = await published(READING);
    expect(await publishTest(database().db, by(testId))).toEqual({
      ok: false,
      reason: "already_published",
    });
  });

  it("records who published it and when", async () => {
    const testId = await published(READING);
    const record = await adminActionsAbout(database().db, "test", testId);
    expect(record.map((line) => [line.adminId, line.what, line.at])).toEqual([
      [admin.userId, "published the Test", NOW],
    ]);
  });
});

describe("telling Students that new Tests are ready (stories 23 and 50; decision 112)", () => {
  it("notifies every active Student once, and never an Admin", async () => {
    const students = [await person("student"), await person("student")];
    const gone = await person("student", false);
    const testId = await published(READING);
    for (const student of students) {
      const [news] = await listNotifications(database().db, student);
      expect(news).toMatchObject({
        kind: "tests",
        title: "New Reading Express Mock",
        link: "/tests?module=reading",
      });
      expect(news?.text).toContain("Rooftop gardens");
    }
    expect(await listNotifications(database().db, gone)).toEqual([]);
    expect(await listNotifications(database().db, admin.userId)).toEqual([]);
    await hideTest(database().db, by(testId));
    expect(await publishTest(database().db, by(testId, LATER))).toEqual({
      ok: true,
      announced: false,
    });
    expect(await listNotifications(database().db, students[0] ?? "")).toHaveLength(1);
  });

  it("reads a Module's news when the Student opens that Module's Tests", async () => {
    const student = await person("student");
    await published(READING);
    expect(await readNewTestsNews(database().db, student, "listening", LATER)).toBe(0);
    expect(await readNewTestsNews(database().db, student, "reading", LATER)).toBe(1);
    const [news] = await listNotifications(database().db, student);
    expect(news?.readAt).toEqual(LATER);
  });

  it("emails, through the mail queue, only the Students the job is given", async () => {
    const sent: { to: string; studentId: string; count: number }[] = [];
    const job = newTestsMailJob({
      recipients: () =>
        Promise.resolve([
          { studentId: randomUUID(), email: "wants@example.com" },
          { studentId: randomUUID(), email: "also@example.com" },
        ]),
      sendMail: (request) => {
        sent.push({
          to: request.to,
          studentId: request.studentId,
          count: request.message.data.count,
        });
        return Promise.resolve();
      },
    });
    const log = memoryLogger();
    expect(NEW_TESTS_MAIL.name).toBe(job.name);
    await job.handle(
      NEW_TESTS_MAIL.envelope({ count: 1 }, "7b1f6f3e-8d2a-4d4c-9a51-0b7c7d1f0a11"),
      log.logger,
    );
    expect(sent.map((mail) => [mail.to, mail.count])).toEqual([
      ["wants@example.com", 1],
      ["also@example.com", 1],
    ]);
    expect(log.text()).not.toContain("example.com");
    expect(log.lines().some((line) => line["sent"] === 2)).toBe(true);
  });
});

describe("hiding (story 227)", () => {
  it("stops new Attempts, keeps the Test and lets it be published again", async () => {
    const testId = await published(READING);
    const started = await startVersion(database().db, testId);
    expect(await hideTest(database().db, by(testId))).toEqual({ ok: true });
    expect(await stateOf(testId)).toBe("hidden");
    expect(await startVersion(database().db, testId)).toBeNull();
    expect(started === null ? null : await testVersion(database().db, started.versionId)).toEqual(
      expect.objectContaining({ testId, number: 1 }),
    );
    const record = await adminActionsAbout(database().db, "test", testId);
    expect(record.map((line) => line.what)).toEqual(["published the Test", "hid the Test"]);
    expect((await publishTest(database().db, by(testId))).ok).toBe(true);
  });

  it("refuses to hide a Draft or an unknown Test", async () => {
    const testId = await imported(READING);
    expect(await hideTest(database().db, by(testId))).toEqual({
      ok: false,
      reason: "not_published",
    });
    expect(await hideTest(database().db, by(randomUUID()))).toEqual({
      ok: false,
      reason: "not_found",
    });
  });
});

describe("versions: history stays true (story 228)", () => {
  it("changes a Test nobody has taken in place", async () => {
    const testId = await imported(READING);
    expect(await save(testId, retitled("Green roofs"))).toEqual({ ok: true, version: 1 });
    const page = await testForAdmin(database().db, testId);
    expect([page?.title, page?.version]).toEqual(["Green roofs", 1]);
  });

  it("makes a new version when the Test has been taken; the earlier Attempt keeps its own", async () => {
    const testId = await published(READING);
    const started = await startVersion(database().db, testId);
    if (started === null) throw new Error("not started");
    expect(started.test.title).toBe("Rooftop gardens");
    expect(await save(testId, retitled("Green roofs"))).toEqual({ ok: true, version: 2 });
    const old = await testVersion(database().db, started.versionId);
    expect([old?.number, old?.test.title]).toEqual([1, "Rooftop gardens"]);
    const next = await startVersion(database().db, testId);
    expect([next?.versionId === started.versionId, next?.test.title]).toEqual([
      false,
      "Green roofs",
    ]);
    expect(await save(testId, retitled("Roof gardens"))).toEqual({ ok: true, version: 3 });
    expect((await testVersion(database().db, next?.versionId ?? ""))?.test.title).toBe(
      "Green roofs",
    );
  });

  it("keeps the files a new version still names, and adds a missing one to the new version only", async () => {
    const testId = await published(WRITING);
    const started = await startVersion(database().db, testId);
    await save(
      testId,
      writingWith((tasks) => [...tasks], "Academic Writing 1, again"),
    );
    expect((await testForAdmin(database().db, testId))?.files).toEqual([
      { name: "internet-access-chart.png", kind: "image", present: true },
    ]);
    await save(testId, writingWith(renamedImage("new-chart.png")));
    const page = await testForAdmin(database().db, testId);
    expect(page?.files).toEqual([{ name: "new-chart.png", kind: "image", present: false }]);
    await startVersion(database().db, testId);
    const added = await addMissingFile(database().db, store.storage, {
      admin,
      testId,
      name: "new-chart.png",
      stream: pngStream(),
      at: NOW,
    });
    expect(added).toEqual({ ok: true });
    const after = await testForAdmin(database().db, testId);
    expect([after?.version, after?.files[0]?.present]).toEqual([3, true]);
    expect((await testVersion(database().db, started?.versionId ?? ""))?.number).toBe(1);
  });

  it("keeps Students on the last complete version while a change to a published Test is unfinished", async () => {
    const testId = await published(WRITING);
    const unfinished = writingWith(renamedImage("later.png"), "Writing, being changed");
    expect(await save(testId, unfinished)).toEqual({ ok: true, version: 2 });
    const page = await testForAdmin(database().db, testId);
    expect([page?.state, page?.problems]).toEqual([
      "published",
      ["these files are missing: later.png"],
    ]);
    expect((await startVersion(database().db, testId))?.test.title).toBe("Academic Writing 1");
    const finished = writingWith((tasks) => [...tasks], "Writing, changed");
    expect(await save(testId, finished)).toEqual({ ok: true, version: 2 });
    expect((await startVersion(database().db, testId))?.test.title).toBe("Writing, changed");
  });

  it("refuses content that is not a valid Test, or that changes its Module or Test Kind", async () => {
    const testId = await imported(READING);
    expect((await save(testId, retitled(""))).ok).toBe(false);
    expect(await save(testId, { ...testJsonOf(READING), kind: "module" })).toEqual({
      ok: false,
      reason: "refused",
      problems: ["The Module and the Test Kind cannot be changed."],
    });
    expect((await save(testId, testJsonOf(WRITING))).ok).toBe(false);
    expect(await save(randomUUID(), {})).toEqual({
      ok: false,
      reason: "not_found",
    });
    expect((await testForAdmin(database().db, testId))?.title).toBe("Rooftop gardens");
  });

  it("gives no version for an unknown id", async () => {
    expect(await testVersion(database().db, randomUUID())).toBeNull();
    expect(await testVersion(database().db, "not-an-id")).toBeNull();
    expect(await startVersion(database().db, "not-an-id")).toBeNull();
  });
});

describe("the Test a Student may start (ticket 19, story 70)", () => {
  it("is the published Test's live version, read without counting it", async () => {
    const testId = await published(READING);
    const shown = await publishedTest(database().db, testId);
    expect(shown).toMatchObject({ testId, number: 1, test: { title: "Rooftop gardens" } });
    expect((await testForAdmin(database().db, testId))?.timesTaken).toBe(0);
  });

  it("is nothing for a Draft, a Hidden Test, or an unknown or malformed id", async () => {
    const draft = await imported(READING);
    const hidden = await published(WRITING);
    await hideTest(database().db, by(hidden));
    for (const id of [draft, hidden, randomUUID(), "not-an-id"])
      expect(await publishedTest(database().db, id)).toBeNull();
  });
});

describe("how many times each Test was taken (story 209)", () => {
  it("counts every Attempt started, across its versions", async () => {
    const testId = await published(READING);
    const other = await imported(WRITING);
    await startVersion(database().db, testId);
    await saveTestContent(database().db, {
      ...by(testId),
      content: { ...testJsonOf(READING), title: "Green roofs" },
    });
    await startVersion(database().db, testId);
    await startVersion(database().db, testId);
    const rows = await listTests(database().db, {});
    const taken = Object.fromEntries(rows.map((row) => [row.id, row.timesTaken]));
    expect(taken).toEqual({ [testId]: 3, [other]: 0 });
    expect((await testForAdmin(database().db, testId))?.timesTaken).toBe(3);
  });
});

describe("deleting (story 229)", () => {
  it("deletes a Test nobody has taken, with its files", async () => {
    const testId = await imported(WRITING);
    expect(store.keys()).toHaveLength(1);
    expect(await deleteTest(database().db, store.storage, by(testId))).toEqual({ ok: true });
    expect(await testForAdmin(database().db, testId)).toBeNull();
    expect(store.keys()).toHaveLength(0);
    const record = await adminActionsAbout(database().db, "test", testId);
    expect(record.map((line) => line.what)).toEqual(["deleted the Test"]);
  });

  it("refuses to delete a Test that has been taken, saying how often", async () => {
    const testId = await published(READING);
    await startVersion(database().db, testId);
    await saveTestContent(database().db, {
      ...by(testId),
      content: { ...testJsonOf(READING), title: "Green roofs" },
    });
    expect(await deleteTest(database().db, store.storage, by(testId))).toEqual({
      ok: false,
      reason: "taken",
      timesTaken: 1,
    });
    expect(await stateOf(testId)).toBe("published");
    expect(await deleteTest(database().db, store.storage, by(randomUUID()))).toEqual({
      ok: false,
      reason: "not_found",
    });
  });
});

describe("copying (story 231)", () => {
  it("makes a Draft with the same content and files; the copy keeps its files when the first goes", async () => {
    const testId = await published(WRITING);
    const copied = await copyTest(database().db, by(testId));
    if (!copied.ok) throw new Error("not copied");
    const copy = await testForAdmin(database().db, copied.testId);
    expect(copy).toMatchObject({
      title: "Copy of Academic Writing 1",
      state: "draft",
      version: 1,
      timesTaken: 0,
      files: [{ name: "internet-access-chart.png", kind: "image", present: true }],
    });
    expect(await stateOf(testId)).toBe("published");
    expect(await deleteTest(database().db, store.storage, by(testId))).toEqual({ ok: true });
    expect(store.keys()).toHaveLength(1);
    const left = await exportTest(database().db, store.storage, copied.testId);
    expect(left === null ? [] : namesIn(left.bytes)).toContain(
      "copy-of-academic-writing-1/internet-access-chart.png",
    );
    expect(await copyTest(database().db, by(randomUUID()))).toEqual({
      ok: false,
      reason: "not_found",
    });
    const record = await adminActionsAbout(database().db, "test", copied.testId);
    expect(record.map((line) => line.what)).toEqual(["made the Test as a copy"]);
  });

  it("keeps a long title within the format's 120 characters", async () => {
    const long = "A".repeat(120);
    const testId = await imported(READING);
    await saveTestContent(database().db, {
      ...by(testId),
      content: { ...testJsonOf(READING), title: long },
    });
    const copied = await copyTest(database().db, by(testId));
    const copy = copied.ok ? await testForAdmin(database().db, copied.testId) : null;
    expect(copy?.title).toHaveLength(120);
    expect(copy?.title.startsWith("Copy of AAA")).toBe(true);
  });
});

async function reimport(zip: Uint8Array): Promise<string> {
  const report = await importTests(database().db, store.storage, {
    admin,
    zip,
    sourceName: "download.zip",
    checkVideo: playingVideos,
    at: LATER,
  });
  return report.tests[0]?.testId ?? "";
}

describe("downloading in the Standard Test Format (story 230)", () => {
  it.each([[READING], [WRITING], [LISTENING]])(
    "gives %s as a zip folder that imports again unchanged",
    async (name) => {
      const testId = await imported(name);
      const download = await exportTest(database().db, store.storage, testId);
      if (download === null) throw new Error("no download");
      expect(download.fileName).toMatch(/^[a-z0-9-]+\.zip$/);
      expect(namesIn(download.bytes).sort()).toEqual(
        Object.keys(folderFiles(name))
          .map((file) => `${download.fileName.replace(/\.zip$/, "")}/${file}`)
          .sort(),
      );
      const original = await testForAdmin(database().db, testId);
      const reimported = await testForAdmin(database().db, await reimport(download.bytes));
      expect(reimported?.content).toEqual(original?.content);
      expect(reimported?.files).toEqual(original?.files);
      expect(reimported?.problems).toEqual(original?.problems);
    },
  );

  it("passes the format's own checker as the original folder does", async () => {
    const testId = await imported(WRITING);
    const download = await exportTest(database().db, store.storage, testId);
    if (download === null) throw new Error("no download");
    const original = zipFiles(
      Object.entries(folderFiles(WRITING)).map(([file, bytes]) => ({
        name: `${WRITING}/${file}`,
        bytes,
      })),
    );
    expect(checkZip(download.bytes).result).toBe(checkZip(original).result);
  });

  it("gives nothing for an unknown Test", async () => {
    expect(await exportTest(database().db, store.storage, randomUUID())).toBeNull();
    expect(await exportTest(database().db, store.storage, "not-an-id")).toBeNull();
  });
});
