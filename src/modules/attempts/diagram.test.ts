import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";

import { testFileSchema } from "@/lib/test-format";
import { zipFiles } from "@/lib/zip";
import type { Uploader } from "@/modules/files";
import { importTests, publishTest } from "@/modules/question-bank";
import { freshTestDatabase } from "@tests/support/database";
import { fakeStorage } from "@tests/support/fake-storage";
import { formatFolders } from "@tests/support/format-checker";
import { playingVideos } from "@tests/support/videos";

import { attemptDiagrams, openAttempt, startAttempt, submitAttempt } from "./index";

/**
 * Ticket 09 (stories 65 and 75; ADR 0005): a Reading Attempt with a Diagram Label Completion
 * group carries its diagram by a short-lived address signed for that Student's open Attempt, and
 * never its accepted labels. Nobody else's Attempt opens; a submitted one gives no sheet at all.
 * Through the module's interface, against a real PostgreSQL.
 */

const database = freshTestDatabase();
const store = fakeStorage();
const NOW = new Date("2026-12-10T06:00:00Z");
const at = (minutes: number): Date => new Date(NOW.getTime() + minutes * 60 * 1000);
const ADMIN_ID = randomUUID();
const admin: Uploader = { userId: ADMIN_ID, role: "admin" };

function fileOf(folder: string, name: string): Uint8Array {
  const bytes = formatFolders("examples").find((item) => item.name === folder)?.files[name];
  if (bytes === undefined) throw new Error(`no ${folder}/${name}`);
  return bytes;
}

/** The Rooftop Gardens example with its gap group turned into a diagram's labels. */
function diagramTest(): string {
  const raw = new TextDecoder().decode(fileOf("reading-express-rooftop-gardens", "test.json"));
  const test = testFileSchema.parse(JSON.parse(raw));
  if (test.module !== "reading") throw new Error("not Reading");
  const [passage] = test.reading.passages;
  if (passage === undefined) throw new Error("no passage");
  passage.groups[1] = {
    type: "diagram_label_completion",
    instruction: "Label the diagram. Write NO MORE THAN TWO WORDS for each answer.",
    wordLimit: 2,
    image: "roof.png",
    questions: [
      { number: 4, prompt: "Label 4", answers: ["drainage layer"] },
      { number: 5, prompt: "Label 5", answers: ["(the) soil"] },
    ],
  };
  return JSON.stringify(test);
}

async function published(): Promise<string> {
  const prefix = `t-${randomUUID()}`;
  const report = await importTests(database().db, store.storage, {
    admin,
    zip: zipFiles([
      { name: `${prefix}/test.json`, bytes: new TextEncoder().encode(diagramTest()) },
      {
        name: `${prefix}/roof.png`,
        bytes: fileOf("writing-module-academic-writing-1", "internet-access-chart.png"),
      },
    ]),
    sourceName: "diagram.zip",
    checkVideo: playingVideos,
    at: NOW,
  });
  const testId = report.tests[0]?.testId;
  if (typeof testId !== "string") throw new Error("not imported");
  const result = await publishTest(database().db, { adminId: ADMIN_ID, testId, at: NOW });
  if (!result.ok) throw new Error("not published");
  return testId;
}

async function addUser(role: "student" | "admin", id: string = randomUUID()): Promise<string> {
  await database().db.execute(
    sql`INSERT INTO users (id, name, email, role, active, created_at, updated_at)
        VALUES (${id}, 'Someone', ${`${randomUUID()}@example.com`}, ${role}, true, now(), now())`,
  );
  return id;
}

const open = (studentId: string, attemptId: string, when: Date) =>
  openAttempt(database().db, { studentId, attemptId, at: when }, store.storage);

let student: string;
let attemptId: string;

beforeAll(async () => {
  await addUser("admin", ADMIN_ID);
});

beforeEach(async () => {
  student = await addUser("student");
  const started = await startAttempt(database().db, {
    studentId: student,
    testId: await published(),
    at: NOW,
  });
  if (!started.ok) throw new Error(`not started: ${started.reason}`);
  attemptId = started.attemptId;
});

describe("a diagram in a Reading Attempt (ticket 09)", () => {
  it("comes by a signed address, with its labels' boxes and no accepted answers", async () => {
    const opened = await open(student, attemptId, at(1));
    if (opened?.state !== "running" || opened.sheet.module !== "reading")
      throw new Error("not a running Reading Attempt");
    const groups = opened.sheet.passages.flatMap((passage) => passage.groups);
    const diagram = groups.find((group) => group.type === "diagram_label_completion");
    expect(diagram?.image).toMatch(/^https?:\/\//);
    expect(diagram?.image).not.toContain("roof.png");
    expect(diagram?.questions.map((question) => question.prompt)).toEqual(["Label 4", "Label 5"]);
    expect(groups.filter((group) => group.image !== null)).toHaveLength(1);
    expect(JSON.stringify(opened.sheet)).not.toContain("drainage layer");
  });

  it("has an address that lasts an hour, for a part that opens late in the test", async () => {
    const opened = await open(student, attemptId, at(1));
    if (opened?.state !== "running" || opened.sheet.module !== "reading")
      throw new Error("not a running Reading Attempt");
    const groups = opened.sheet.passages.flatMap((passage) => passage.groups);
    const image = groups.find((group) => group.type === "diagram_label_completion")?.image ?? "";
    expect(new URL(image).searchParams.get("expires")).toBe("3600");
  });

  it("is never given to another Student", async () => {
    expect(await open(await addUser("student"), attemptId, at(1))).toBeNull();
  });

  it("is no longer given once the Attempt is submitted", async () => {
    await submitAttempt(database().db, { studentId: student, attemptId, at: at(2) });
    expect(await open(student, attemptId, at(3))).toEqual({ state: "submitted", attemptId });
  });
});

describe("a diagram on the Result (ticket 09, story 73)", () => {
  const diagrams = (studentId: string) =>
    attemptDiagrams(database().db, { studentId, attemptId, at: at(5) }, store.storage);

  it("is given, signed, to the Student once the Attempt is submitted", async () => {
    expect(await diagrams(student)).toEqual([]);
    await submitAttempt(database().db, { studentId: student, attemptId, at: at(2) });
    const [only, ...rest] = await diagrams(student);
    expect(rest).toEqual([]);
    expect(only?.numbers).toEqual([4, 5]);
    expect(only?.instruction).toMatch(/^Label the diagram/);
    expect(only?.image).toMatch(/^https?:\/\//);
  });

  it("is never given to another Student", async () => {
    await submitAttempt(database().db, { studentId: student, attemptId, at: at(2) });
    expect(await diagrams(await addUser("student"))).toEqual([]);
  });
});
