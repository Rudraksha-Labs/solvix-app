import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";

import { WRITING_MAX } from "@/lib/forms/attempts";
import { zipFiles } from "@/lib/zip";
import type { Uploader } from "@/modules/files";
import { recordPremiumPeriod } from "@/modules/premium";
import { importTests, publishTest } from "@/modules/question-bank";
import { freshTestDatabase } from "@tests/support/database";
import { fakeStorage } from "@tests/support/fake-storage";
import { formatFolders } from "@tests/support/format-checker";
import { playingVideos } from "@tests/support/videos";

import {
  attemptInProgress,
  finishedAttempt,
  openAttempt,
  saveAnswers,
  startAttempt,
  startFacts,
  submitAttempt,
  takeableModule,
} from "./index";

/**
 * Ticket 27 (stories 109 to 117; ADR 0004): a Writing Attempt. Its tasks reach the browser without
 * their Model Answers; each task's text is saved as the Student writes, under one timer; the
 * server keeps the clock. Through the module's interface, against a real PostgreSQL.
 */

const database = freshTestDatabase();
const store = fakeStorage();
const NOW = new Date("2026-12-10T06:00:00Z");
const MINUTE = 60 * 1000;
const at = (minutes: number): Date => new Date(NOW.getTime() + minutes * MINUTE);

const ADMIN_ID = randomUUID();
const admin: Uploader = { userId: ADMIN_ID, role: "admin" };

function exampleFiles(name: string): readonly { name: string; bytes: Uint8Array }[] {
  const folder = formatFolders("examples").find((item) => item.name === name);
  if (folder === undefined) throw new Error(`no example ${name}`);
  const prefix = `t-${randomUUID()}`;
  return Object.entries(folder.files).map(([file, bytes]) => ({
    name: `${prefix}/${file}`,
    bytes,
  }));
}

async function published(files: readonly { name: string; bytes: Uint8Array }[]): Promise<string> {
  const report = await importTests(database().db, store.storage, {
    admin,
    zip: zipFiles([...files]),
    sourceName: "writing.zip",
    checkVideo: playingVideos,
    at: NOW,
  });
  const testId = report.tests[0]?.testId;
  if (typeof testId !== "string") throw new Error("not imported");
  const result = await publishTest(database().db, { adminId: ADMIN_ID, testId, at: NOW });
  if (!result.ok) throw new Error("not published");
  return testId;
}

const moduleTest = (): Promise<string> =>
  published(exampleFiles("writing-module-academic-writing-1"));
const expressTest = (): Promise<string> => published(exampleFiles("writing-express-two-rivers"));

async function addUser(role: "student" | "admin", id: string = randomUUID()): Promise<string> {
  await database().db.execute(
    sql`INSERT INTO users (id, name, email, role, active, created_at, updated_at)
        VALUES (${id}, 'Someone', ${`${randomUUID()}@example.com`}, ${role}, true, now(), now())`,
  );
  return id;
}

async function onPlus(studentId: string): Promise<void> {
  await recordPremiumPeriod(database().db, {
    studentId,
    tierRank: 1,
    startsAt: at(-60),
    endsAt: at(60 * 24 * 30),
    createdBy: ADMIN_ID,
  });
}

async function started(studentId: string, testId: string): Promise<string> {
  const result = await startAttempt(database().db, { studentId, testId, at: NOW });
  if (!result.ok) throw new Error(`not started: ${result.reason}`);
  return result.attemptId;
}

const open = (studentId: string, attemptId: string, when: Date) =>
  openAttempt(database().db, { studentId, attemptId, at: when }, store.storage);

const save = (
  studentId: string,
  attemptId: string,
  answers: { number: number; value: string }[],
  when = at(1),
) => saveAnswers(database().db, { studentId, attemptId, answers, at: when });

let student: string;

beforeAll(async () => {
  await addUser("admin", ADMIN_ID);
});

beforeEach(async () => {
  await database().db.execute(sql`truncate attempts, allowance_uses cascade`);
  student = await addUser("student");
});

describe("Writing can be taken (ticket 27)", () => {
  it("is a Module with a test screen", () => {
    expect(takeableModule("writing")).toBe(true);
    expect(takeableModule("speaking")).toBe(false);
  });
});

describe("the start page of a Writing Test", () => {
  it("names a Module Test's two tasks with their minimum words and pictures", async () => {
    const testId = await moduleTest();
    const facts = await startFacts(database().db, { studentId: student, testId, at: NOW });
    expect(facts).toMatchObject({
      module: "writing",
      kind: "module",
      minutes: 60,
      passages: 2,
      questions: 0,
      passageTitle: null,
      parts: [],
      tasks: [
        { name: "Task 1", minWords: 150, picture: true },
        { name: "Task 2", minWords: 250, picture: false },
      ],
    });
  });

  it("gives an Express Test's one task no name", async () => {
    const testId = await expressTest();
    const facts = await startFacts(database().db, { studentId: student, testId, at: NOW });
    expect(facts?.tasks).toEqual([{ name: null, minWords: 50, picture: true }]);
  });
});

describe("a Writing Module Mock under one timer (story 112)", () => {
  it("opens with both tasks, their pictures by signed address and no Model Answer", async () => {
    await onPlus(student);
    const attemptId = await started(student, await moduleTest());
    const opened = await open(student, attemptId, at(1));
    if (opened?.state !== "running") throw new Error("not running");
    expect(opened.module).toBe("writing");
    expect(opened.deadline).toEqual(at(60));
    expect(opened.minutes).toBe(60);
    expect(opened.recording).toBeNull();
    if (opened.sheet.module !== "writing") throw new Error("not a Writing sheet");
    const [first, second] = opened.sheet.tasks;
    expect(first).toMatchObject({ number: 1, name: "Task 1", minWords: 150 });
    expect(first?.image).toMatch(/^https?:\/\//);
    expect(second).toMatchObject({ number: 2, name: "Task 2", minWords: 250, image: null });
    expect(JSON.stringify(opened)).not.toContain("modelAnswer");
    expect(JSON.stringify(opened)).not.toContain("The bar chart compares the share");
  });

  it("keeps each task's text, with its paragraphs, and gives it back on any device", async () => {
    await onPlus(student);
    const attemptId = await started(student, await moduleTest());
    const essay = `${"A long first paragraph. ".repeat(150)}\n\nThe second paragraph.`;
    expect(
      await save(student, attemptId, [
        { number: 1, value: "The chart shows three districts." },
        { number: 2, value: essay },
      ]),
    ).toEqual({ ok: true, deadline: at(60), now: at(1) });
    const opened = await open(student, attemptId, at(2));
    if (opened?.state !== "running") throw new Error("not running");
    expect(opened.answers).toEqual({ 1: "The chart shows three districts.", 2: essay });
  });

  it("clears a task's text when it is emptied", async () => {
    await onPlus(student);
    const attemptId = await started(student, await moduleTest());
    await save(student, attemptId, [{ number: 1, value: "Words" }]);
    await save(student, attemptId, [{ number: 1, value: "" }]);
    const opened = await open(student, attemptId, at(2));
    expect(opened?.state === "running" ? opened.answers : null).toEqual({});
  });

  it("refuses a task the Test does not have", async () => {
    await onPlus(student);
    const attemptId = await started(student, await moduleTest());
    expect(await save(student, attemptId, [{ number: 3, value: "Words" }])).toEqual({
      ok: false,
      reason: "unknown_question",
    });
  });

  it("refuses a text longer than the longest kept", async () => {
    await onPlus(student);
    const attemptId = await started(student, await moduleTest());
    const result = await save(student, attemptId, [
      { number: 1, value: "x".repeat(WRITING_MAX + 1) },
    ]);
    expect(result).toEqual({ ok: false, reason: "too_long" });
  });

  it("refuses writing after the deadline and its grace, and submits by the clock", async () => {
    await onPlus(student);
    const attemptId = await started(student, await moduleTest());
    expect(await save(student, attemptId, [{ number: 1, value: "Late" }], at(61))).toEqual({
      ok: false,
      reason: "closed",
    });
    expect(await attemptInProgress(database().db, student, at(61))).toBeNull();
    const done = await finishedAttempt(database().db, { studentId: student, attemptId });
    expect(done).toMatchObject({ state: "submitted", submittedBy: "clock", answers: {} });
  });

  it("is submitted with both texts as they were saved", async () => {
    await onPlus(student);
    const attemptId = await started(student, await moduleTest());
    await save(student, attemptId, [
      { number: 1, value: "Task one words." },
      { number: 2, value: "Task two words." },
    ]);
    const input = { studentId: student, attemptId, at: at(50) };
    expect(await submitAttempt(database().db, input)).toMatchObject({ ok: true });
    const done = await finishedAttempt(database().db, { studentId: student, attemptId });
    expect(done).toMatchObject({
      state: "submitted",
      submittedBy: "student",
      answers: { 1: "Task one words.", 2: "Task two words." },
    });
  });

  it("is not opened, saved or submitted for another Student", async () => {
    await onPlus(student);
    const attemptId = await started(student, await moduleTest());
    const other = await addUser("student");
    expect(await open(other, attemptId, at(1))).toBeNull();
    expect(await save(other, attemptId, [{ number: 1, value: "Not mine" }])).toEqual({
      ok: false,
      reason: "not_found",
    });
  });
});

describe("a Writing Express Mock (story 113)", () => {
  it("has one short task on its own short timer, open to a Basic Student", async () => {
    const attemptId = await started(student, await expressTest());
    const opened = await open(student, attemptId, at(1));
    if (opened?.state !== "running" || opened.sheet.module !== "writing")
      throw new Error("not a running Writing Attempt");
    expect(opened.kind).toBe("express");
    expect(opened.deadline).toEqual(at(10));
    expect(opened.sheet.tasks).toHaveLength(1);
    expect(opened.sheet.tasks[0]).toMatchObject({ number: 1, name: null, minWords: 50 });
  });
});

describe("a Reading answer stays short", () => {
  it("is refused when longer than an answer may be", async () => {
    const folder = formatFolders("examples").find(
      (item) => item.name === "reading-express-rooftop-gardens",
    );
    if (folder === undefined) throw new Error("no Reading example");
    const testId = await published(
      Object.entries(folder.files).map(([name, bytes]) => ({ name: `r/${name}`, bytes })),
    );
    const attemptId = await started(student, testId);
    expect(await save(student, attemptId, [{ number: 1, value: "x".repeat(201) }])).toEqual({
      ok: false,
      reason: "too_long",
    });
  });
});
