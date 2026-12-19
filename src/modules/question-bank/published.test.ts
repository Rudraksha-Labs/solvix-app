import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";

import type { Uploader } from "@/modules/files";
import { zipFiles, type ZipFile } from "@/lib/zip";
import { freshTestDatabase } from "@tests/support/database";
import { fakeStorage, type FakeStorage } from "@tests/support/fake-storage";
import { formatFolders } from "@tests/support/format-checker";

import {
  hideTest,
  importTests,
  detailsFor,
  publishedIndex,
  publishedTests,
  publishTest,
  saveTestContent,
} from "./index";
import { playingVideos } from "@tests/support/videos";

/**
 * Ticket 24 (stories 63 and 69): the published Tests as the Tests page lists them, first
 * published first, with their title, length and size; never a Draft, a Hidden Test or an
 * unfinished change. Against a real PostgreSQL, with the file store faked at its port.
 */

const database = freshTestDatabase();
const EXAMPLES = formatFolders("examples");
const NOW = new Date("2026-12-10T06:00:00Z");
const at = (minutes: number): Date => new Date(NOW.getTime() + minutes * 60 * 1000);

let store: FakeStorage;
let admin: Uploader;

beforeEach(async () => {
  store = fakeStorage();
  await database().db.execute(sql`truncate tests, test_imports, files, users cascade`);
  const id = randomUUID();
  await database().db.execute(
    sql`INSERT INTO users (id, name, email, role, active, created_at, updated_at)
        VALUES (${id}, 'Admin', ${`${id}@example.com`}, 'admin', true, now(), now())`,
  );
  admin = { userId: id, role: "admin" };
});

function folder(name: string): ZipFile[] {
  const found = EXAMPLES.find((item) => item.name === name);
  if (found === undefined) throw new Error(`no example ${name}`);
  return Object.entries(found.files).map(([file, bytes]) => ({ name: `${name}/${file}`, bytes }));
}

async function imported(name: string, minutes = 0): Promise<string> {
  const report = await importTests(database().db, store.storage, {
    admin,
    zip: zipFiles(folder(name)),
    sourceName: `${name}.zip`,
    checkVideo: playingVideos,
    at: at(minutes),
  });
  const testId = report.tests[0]?.testId;
  if (typeof testId !== "string") throw new Error("not imported");
  return testId;
}

const by = (testId: string, minutes = 0) => ({ adminId: admin.userId, testId, at: at(minutes) });

async function published(name: string, minutes: number): Promise<string> {
  const testId = await imported(name);
  const result = await publishTest(database().db, by(testId, minutes));
  if (!result.ok) throw new Error(`not published: ${JSON.stringify(result)}`);
  return testId;
}

describe("the published Tests a Student sees (ticket 24)", () => {
  it("lists only published Tests, first published first, with title, length and size", async () => {
    const writing = await published("writing-express-two-rivers", 5);
    const reading = await published("reading-express-rooftop-gardens", 1);
    await imported("listening-express-joining-the-library");
    expect(await publishedTests(database().db)).toEqual([
      expect.objectContaining({ id: reading, module: "reading", kind: "express" }),
      expect.objectContaining({ id: writing, module: "writing", kind: "express", size: "1 task" }),
    ]);
    const [first] = await publishedTests(database().db);
    expect(Object.keys(first ?? {}).sort()).toEqual(
      ["id", "kind", "minutes", "module", "size", "title"].sort(),
    );
    expect(first?.size).toMatch(/^\d+ questions$/);
    expect(JSON.stringify(first)).not.toMatch(/answers|explanation/);
  });

  it("drops a Test once hidden (story 69)", async () => {
    const testId = await published("reading-express-rooftop-gardens", 1);
    await hideTest(database().db, by(testId, 2));
    expect(await publishedTests(database().db)).toEqual([]);
  });

  it("keeps the order of the first publishing when a Test is hidden and published again", async () => {
    const first = await published("reading-express-rooftop-gardens", 1);
    const second = await published("writing-express-two-rivers", 2);
    await hideTest(database().db, by(first, 3));
    await publishTest(database().db, by(first, 4));
    const ids = (await publishedTests(database().db)).map((test) => test.id);
    expect(ids).toEqual([first, second]);
  });

  it("keeps the last complete version while a change is unfinished, then shows the change", async () => {
    const testId = await published("writing-module-academic-writing-1", 1);
    const before = (await publishedTests(database().db))[0]?.title;
    const json = writingJson();
    await saveTestContent(database().db, { ...by(testId, 2), content: withMissingImage(json) });
    expect((await publishedTests(database().db))[0]?.title).toBe(before);
    await saveTestContent(database().db, {
      ...by(testId, 3),
      content: { ...json, title: "Later" },
    });
    expect((await publishedTests(database().db))[0]?.title).toBe("Later");
  });
});

describe("the index of published Tests and the details of a few (decision 186)", () => {
  it("lists every published Test's id, Module, Test Kind and title, first published first", async () => {
    const writing = await published("writing-express-two-rivers", 5);
    const reading = await published("reading-express-rooftop-gardens", 1);
    await imported("listening-express-joining-the-library");
    const index = await publishedIndex(database().db);
    expect(index.map((test) => [test.id, test.module, test.kind])).toEqual([
      [reading, "reading", "express"],
      [writing, "writing", "express"],
    ]);
    expect(Object.keys(index[0] ?? {}).sort()).toEqual(["id", "kind", "module", "title"]);
  });

  it("gives the details of only the Tests asked for, in the Question Bank's order", async () => {
    const writing = await published("writing-express-two-rivers", 5);
    const reading = await published("reading-express-rooftop-gardens", 1);
    expect((await publishedTests(database().db, [writing])).map((test) => test.id)).toEqual([
      writing,
    ]);
    expect(
      (await publishedTests(database().db, [writing, reading])).map((test) => test.id),
    ).toEqual([reading, writing]);
    expect(await publishedTests(database().db, [])).toEqual([]);
  });

  it("never gives the details of a Test that is not published", async () => {
    const draft = await imported("reading-express-rooftop-gardens");
    expect(await publishedTests(database().db, [draft])).toEqual([]);
  });

  it("gives the details of Tests chosen from the index in their places; null for none (Home, Progress)", async () => {
    const ids = {
      writing: await published("writing-express-two-rivers", 5),
      reading: await published("reading-express-rooftop-gardens", 1),
      draft: await imported("listening-express-joining-the-library"),
    };
    const [first, second] = await publishedIndex(database().db);
    if (first === undefined || second === undefined) throw new Error("not indexed");
    const details = await detailsFor(database().db, [
      second,
      null,
      first,
      { ...first, id: ids.draft },
    ]);
    expect(details.map((test) => test?.id ?? null)).toEqual([ids.writing, null, ids.reading, null]);
    expect(details[2]?.minutes).toBeGreaterThan(0);
    expect(details[2]?.size).toMatch(/questions?$/);
  });
});

type Json = Record<string, unknown>;

function writingJson(): Json {
  const found = EXAMPLES.find((item) => item.name === "writing-module-academic-writing-1");
  const parsed: unknown = JSON.parse(new TextDecoder().decode(found?.files["test.json"]));
  if (typeof parsed !== "object" || parsed === null) throw new Error("no json");
  return { ...parsed };
}

/** The same Test, retitled, with its first task naming a picture it does not have. */
function withMissingImage(json: Json): Json {
  const writing = json["writing"];
  if (typeof writing !== "object" || writing === null || !("tasks" in writing)) return json;
  const { tasks } = writing;
  if (!Array.isArray(tasks)) return json;
  const list: readonly unknown[] = tasks;
  const [first, ...rest] = list;
  return {
    ...json,
    title: "Unfinished",
    writing: { tasks: [{ ...Object(first), image: "missing.png" }, ...rest] },
  };
}
