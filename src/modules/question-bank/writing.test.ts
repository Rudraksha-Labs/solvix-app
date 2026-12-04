import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";
import sharp from "sharp";

import { testFileSchema } from "@/lib/test-format";
import { zipFiles } from "@/lib/zip";
import type { Uploader } from "@/modules/files";
import { freshTestDatabase } from "@tests/support/database";
import { fakeStorage, type FakeStorage } from "@tests/support/fake-storage";
import { formatFolders } from "@tests/support/format-checker";
import { playingVideos } from "@tests/support/videos";

import {
  addMissingFile,
  importTests,
  pictureAddresses,
  publishTest,
  testForAdmin,
  type ImportedTest,
} from "./index";

/**
 * Ticket 28 (stories 221 and 222; ADR 0009): Writing Tests in the Question Bank. A Writing Test
 * folder is imported with its pictures, kept privately and linked to their tasks; a Test naming a
 * picture not uploaded stays a Draft listing it; a Writing Module Test is published only with
 * Task 1 and Task 2, each with its minimum and its Model Answer; the Admin sees each picture by a
 * short-lived address. Through the module's interface, against a real PostgreSQL, with the store
 * faked at its port.
 */

const database = freshTestDatabase();
const NOW = new Date("2026-12-04T06:00:00Z");
const EXAMPLES = formatFolders("examples");
const MODULE = "writing-module-academic-writing-1";
const EXPRESS = "writing-express-two-rivers";
const CHART = "internet-access-chart.png";

let store: FakeStorage;
let admin: Uploader;

beforeEach(async () => {
  store = fakeStorage();
  await database().db.execute(
    sql`truncate tests, test_imports, files, notifications, admin_actions, users cascade`,
  );
  const { rows } = await database().db.execute<{ id: string }>(
    sql`INSERT INTO users (name, email, role, active, created_at, updated_at)
        VALUES ('An Admin', ${`${randomUUID()}@example.com`}, 'admin', true, now(), now())
        RETURNING id`,
  );
  admin = { userId: rows[0]?.id ?? "", role: "admin" };
});

function folderOf(name: string): Readonly<Record<string, Uint8Array>> {
  const found = EXAMPLES.find((folder) => folder.name === name);
  if (found === undefined) throw new Error(`no example ${name}`);
  return found.files;
}

type Task = Record<string, unknown>;

/** The example's test.json with its tasks changed. */
function withTasks(name: string, change: (tasks: readonly Task[]) => unknown): Uint8Array {
  const test = testFileSchema.parse(
    JSON.parse(new TextDecoder().decode(folderOf(name)["test.json"])),
  );
  if (test.module !== "writing") throw new Error("not writing");
  return new TextEncoder().encode(
    JSON.stringify({ ...test, writing: { tasks: change(test.writing.tasks) } }),
  );
}

async function importFolder(files: Readonly<Record<string, Uint8Array>>): Promise<ImportedTest> {
  const report = await importTests(database().db, store.storage, {
    admin,
    zip: zipFiles(Object.entries(files).map(([name, bytes]) => ({ name: `w/${name}`, bytes }))),
    sourceName: "writing.zip",
    at: NOW,
    checkVideo: playingVideos,
  });
  const [test] = report.tests;
  if (test === undefined) throw new Error("nothing imported");
  return test;
}

const by = (testId: string) => ({ adminId: admin.userId, testId, at: NOW });

async function* once(bytes: Uint8Array): AsyncGenerator<Uint8Array> {
  await Promise.resolve();
  yield bytes;
}

async function picture(): Promise<Uint8Array> {
  const made = sharp({ create: { width: 8, height: 6, channels: 3, background: "#2f9e6e" } });
  return new Uint8Array(await made.png().toBuffer());
}

describe("importing a Writing Test with its pictures (stories 221 and 222)", () => {
  it("keeps the picture privately, linked to its task, and shows it to the Admin by a short-lived address", async () => {
    const imported = await importFolder(folderOf(MODULE));
    expect([imported.outcome, imported.reasons]).toEqual(["accepted", []]);
    const testId = imported.testId ?? "";
    const addresses = await pictureAddresses(database().db, store.storage, { testId, at: NOW });
    expect(addresses.map((item) => item.name)).toEqual([CHART]);
    expect(addresses[0]?.url).toMatch(/^https:\/\/store\.test\/read\/files\/[0-9a-f-]{36}\?/);
    expect(addresses[0]?.url).not.toContain("internet-access-chart");
    const page = await testForAdmin(database().db, testId);
    const content = page?.content;
    expect(content?.module === "writing" ? content.writing.tasks[0]?.image : null).toBe(CHART);
  });

  it("imports an Express Test with one task and its Model Answer, ready to publish", async () => {
    const imported = await importFolder(folderOf(EXPRESS));
    expect(imported.outcome).toBe("accepted");
    expect(await publishTest(database().db, by(imported.testId ?? ""))).toEqual({
      ok: true,
      announced: true,
    });
  });

  it("keeps a Test naming a picture not uploaded as a Draft listing it, until it is added", async () => {
    const rest = Object.entries(folderOf(MODULE)).filter(([name]) => name !== CHART);
    const imported = await importFolder(Object.fromEntries(rest));
    const testId = imported.testId ?? "";
    expect([imported.outcome, imported.reasons]).toEqual([
      "draft",
      [`these files are missing: ${CHART}`],
    ]);
    expect(await pictureAddresses(database().db, store.storage, { testId, at: NOW })).toEqual([]);
    expect(await publishTest(database().db, by(testId))).toEqual({
      ok: false,
      reason: "incomplete",
      problems: [`these files are missing: ${CHART}`],
    });
    const added = await addMissingFile(database().db, store.storage, {
      admin,
      testId,
      name: CHART,
      stream: once(await picture()),
      at: NOW,
    });
    expect(added).toEqual({ ok: true });
    expect((await publishTest(database().db, by(testId))).ok).toBe(true);
  });

  it("gives no address for an unknown or malformed Test", async () => {
    for (const testId of [randomUUID(), "not-an-id", "' OR 1=1 --"])
      expect(await pictureAddresses(database().db, store.storage, { testId, at: NOW })).toEqual([]);
  });
});

describe("a Writing Module Test needs Task 1 and Task 2, each with its minimum and Model Answer", () => {
  it("keeps a Module Test with one task as a Draft, and refuses to publish it", async () => {
    const imported = await importFolder({
      ...folderOf(MODULE),
      "test.json": withTasks(MODULE, (tasks) => tasks.slice(0, 1)),
    });
    expect(imported.outcome).toBe("draft");
    expect(imported.reasons).toEqual(["a Writing Module Test has 2 tasks (this has 1)"]);
    const result = await publishTest(database().db, by(imported.testId ?? ""));
    expect(result).toEqual({
      ok: false,
      reason: "incomplete",
      problems: ["a Writing Module Test has 2 tasks (this has 1)"],
    });
  });

  const without = (field: string) => (tasks: readonly Task[]) =>
    tasks.map((task, index) =>
      index === 1
        ? Object.fromEntries(Object.entries(task).filter(([key]) => key !== field))
        : task,
    );

  it.each([
    ["no Model Answer", without("modelAnswer"), "modelAnswer"],
    [
      "an empty Model Answer",
      (t: readonly Task[]) => t.map((k) => ({ ...k, modelAnswer: " " })),
      "modelAnswer",
    ],
    ["no minimum", without("minWords"), "minWords"],
    [
      "a minimum that is not a whole number",
      (t: readonly Task[]) => t.map((k) => ({ ...k, minWords: "150" })),
      "minWords",
    ],
    ["Task 2 before Task 1", (t: readonly Task[]) => [...t].reverse(), "Task 1 first, then Task 2"],
    [
      "Task 1 twice",
      (t: readonly Task[]) => [t[0], { ...t[1], task: 1 }],
      "Task 1 first, then Task 2",
    ],
  ])("refuses a Module Test with %s, keeping nothing", async (_name, change, word) => {
    const imported = await importFolder({
      ...folderOf(MODULE),
      "test.json": withTasks(MODULE, change),
    });
    expect(imported.outcome).toBe("refused");
    expect(imported.testId).toBeNull();
    expect(imported.problems.join(" ")).toContain(word);
    expect(store.keys()).toEqual([]);
  });
});
