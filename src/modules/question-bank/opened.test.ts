import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";

import type { Uploader } from "@/modules/files";
import { zipFiles, type ZipFile } from "@/lib/zip";
import { freshTestDatabase } from "@tests/support/database";
import { fakeStorage, type FakeStorage } from "@tests/support/fake-storage";
import { formatFolders } from "@tests/support/format-checker";
import { playingVideos } from "@tests/support/videos";

import { hideTest, importTests, noteTestOpened, openedTests, publishTest } from "./index";

/**
 * Decision 184 (stories 7 to 14 of the work of 8 December 2026): a Test is "New" to a Student
 * until that Student first opens it. The Question Bank keeps each Student's first opening of each
 * Test; later openings change nothing, and one Student's openings are never another's. Against
 * a real PostgreSQL, with the file store faked at its port.
 */

const database = freshTestDatabase();
const EXAMPLES = formatFolders("examples");
const NOW = new Date("2026-12-10T06:00:00Z");
const at = (minutes: number): Date => new Date(NOW.getTime() + minutes * 60 * 1000);

let store: FakeStorage;
let admin: Uploader;

async function user(role: "admin" | "student"): Promise<string> {
  const id = randomUUID();
  await database().db.execute(
    sql`INSERT INTO users (id, name, email, role, active, created_at, updated_at)
        VALUES (${id}, 'Someone', ${`${id}@example.com`}, ${role}, true, now(), now())`,
  );
  return id;
}

beforeEach(async () => {
  store = fakeStorage();
  await database().db.execute(sql`truncate tests, test_imports, files, users cascade`);
  admin = { userId: await user("admin"), role: "admin" };
});

function folder(name: string): ZipFile[] {
  const found = EXAMPLES.find((item) => item.name === name);
  if (found === undefined) throw new Error(`no example ${name}`);
  return Object.entries(found.files).map(([file, bytes]) => ({ name: `${name}/${file}`, bytes }));
}

async function imported(name: string): Promise<string> {
  const report = await importTests(database().db, store.storage, {
    admin,
    zip: zipFiles(folder(name)),
    sourceName: `${name}.zip`,
    checkVideo: playingVideos,
    at: NOW,
  });
  const testId = report.tests[0]?.testId;
  if (typeof testId !== "string") throw new Error("not imported");
  return testId;
}

async function published(name: string): Promise<string> {
  const testId = await imported(name);
  const result = await publishTest(database().db, { adminId: admin.userId, testId, at: NOW });
  if (!result.ok) throw new Error(`not published: ${JSON.stringify(result)}`);
  return testId;
}

describe("the Tests a Student has opened (decision 184)", () => {
  it("knows none until the Student opens one, then that one", async () => {
    const student = await user("student");
    const reading = await published("reading-express-rooftop-gardens");
    await published("writing-express-two-rivers");
    expect(await openedTests(database().db, student)).toEqual(new Set());
    expect(
      await noteTestOpened(database().db, { studentId: student, testId: reading, at: at(1) }),
    ).toBe(true);
    expect(await openedTests(database().db, student)).toEqual(new Set([reading]));
  });

  it("keeps the first opening: opening again changes nothing", async () => {
    const student = await user("student");
    const testId = await published("reading-express-rooftop-gardens");
    await noteTestOpened(database().db, { studentId: student, testId, at: at(1) });
    expect(await noteTestOpened(database().db, { studentId: student, testId, at: at(2) })).toBe(
      false,
    );
    const rows = await database().db.execute(
      sql`SELECT opened_at FROM test_openings WHERE student_id = ${student}`,
    );
    expect(rows.rows).toHaveLength(1);
    expect(new Date(String(rows.rows[0]?.["opened_at"])).getTime()).toBe(at(1).getTime());
  });

  it("never counts another Student's opening", async () => {
    const one = await user("student");
    const other = await user("student");
    const testId = await published("reading-express-rooftop-gardens");
    await noteTestOpened(database().db, { studentId: other, testId, at: at(1) });
    expect(await openedTests(database().db, one)).toEqual(new Set());
  });

  it("records nothing for a Test that is not published", async () => {
    const student = await user("student");
    const draft = await imported("reading-express-rooftop-gardens");
    expect(
      await noteTestOpened(database().db, { studentId: student, testId: draft, at: NOW }),
    ).toBe(false);
    const hidden = await published("writing-express-two-rivers");
    await hideTest(database().db, { adminId: admin.userId, testId: hidden, at: at(1) });
    expect(
      await noteTestOpened(database().db, { studentId: student, testId: hidden, at: NOW }),
    ).toBe(false);
    expect(
      await noteTestOpened(database().db, { studentId: student, testId: randomUUID(), at: NOW }),
    ).toBe(false);
    expect(await openedTests(database().db, student)).toEqual(new Set());
  });

  it("forgets the openings of a deleted Test", async () => {
    const student = await user("student");
    const testId = await published("reading-express-rooftop-gardens");
    await noteTestOpened(database().db, { studentId: student, testId, at: NOW });
    await database().db.execute(sql`DELETE FROM tests WHERE id = ${testId}`);
    expect(await openedTests(database().db, student)).toEqual(new Set());
  });
});
