import { randomBytes, randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";

import { sealSecret } from "@/lib/security";
import { zipFiles } from "@/lib/zip";
import { saveAnswers, startAttempt, submitAttempt, submittedCounts } from "@/modules/attempts";
import type { Uploader } from "@/modules/files";
import { askForMarking, MARK_WRITING, markWritingJob, type MarkingDeps } from "@/modules/marking";
import { recordPremiumPeriod } from "@/modules/premium";
import { importTests, publishTest } from "@/modules/question-bank";
import { changeAiProvider, changeSetting, STARTING_SETTINGS } from "@/modules/settings";
import { freshTestDatabase } from "@tests/support/database";
import { fakeAiProvider } from "@tests/support/fake-ai-provider";
import { fakeStorage } from "@tests/support/fake-storage";
import { formatFolders } from "@tests/support/format-checker";
import { memoryLogger } from "@tests/support/memory-logger";
import { playingVideos } from "@tests/support/videos";

import { RESULTS_PER_PAGE, resultsPage, type ResultsPageInput } from "./index";

/**
 * Ticket 34 (stories 137, 139 and 270; decision 131): the Results page's lists, one Test Kind
 * at a time, newest first, a page at a time, filtered by Module, each Attempt its own row with
 * the figure its Result shows. Only the Student's own Results. Against a real PostgreSQL.
 */

const database = freshTestDatabase();
const store = fakeStorage();
const NOW = new Date("2026-12-10T06:00:00Z");
const MINUTE = 60 * 1000;
const at = (minutes: number): Date => new Date(NOW.getTime() + minutes * MINUTE);
const ADMIN_ID = randomUUID();
const admin: Uploader = { userId: ADMIN_ID, role: "admin" };
const SEALING_KEY = randomBytes(32);
const CORRELATION_ID = "0b6f1f2e-3c4d-4e5f-8a9b-0c1d2e3f4a5b";

const ids = { express: "", module: "", writing: "", writingExpress: "" };

const range = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, index) => from + index);

/** A Reading Module Test of 40 Multiple Choice questions, B right every time. */
const MODULE_TEST = {
  ...{ format: 2, module: "reading", kind: "module", title: "Market towns", minutes: 60 },
  reading: {
    passages: [range(1, 13), range(14, 26), range(27, 40)].map((numbers, index) => ({
      title: `Part ${String(index + 1)}`,
      paragraphs: [{ letter: "A", text: "It was a market town." }],
      groups: [
        {
          type: "multiple_choice",
          instruction: "Choose the correct letter, A, B or C.",
          questions: numbers.map((number) => ({
            number,
            prompt: `What was the town (${String(number)})?`,
            options: [
              { id: "A", text: "A port" },
              { id: "B", text: "A market town" },
              { id: "C", text: "A pass" },
            ],
            answers: ["B"],
          })),
        },
      ],
    })),
  },
};

function filesOf(name: string): { name: string; bytes: Uint8Array }[] {
  const prefix = `t-${randomUUID()}`;
  if (name === "module") {
    const bytes = new TextEncoder().encode(JSON.stringify(MODULE_TEST));
    return [{ name: `${prefix}/test.json`, bytes }];
  }
  const folder = formatFolders("examples").find((item) => item.name === name);
  if (folder === undefined) throw new Error(`no example ${name}`);
  return Object.entries(folder.files).map(([file, bytes]) => ({
    name: `${prefix}/${file}`,
    bytes,
  }));
}

async function published(name: string): Promise<string> {
  const report = await importTests(database().db, store.storage, {
    admin,
    zip: zipFiles(filesOf(name)),
    sourceName: "tests.zip",
    checkVideo: playingVideos,
    at: NOW,
  });
  const id = report.tests[0]?.testId;
  if (typeof id !== "string") throw new Error("not imported");
  const result = await publishTest(database().db, { adminId: ADMIN_ID, testId: id, at: NOW });
  if (!result.ok) throw new Error("not published");
  return id;
}

async function addStudent(tierRank: 1 | null): Promise<string> {
  const id = randomUUID();
  await database().db.execute(
    sql`INSERT INTO users (id, name, email, role, active, created_at, updated_at)
        VALUES (${id}, 'Asha Gurung', ${`asha-${id}@example.com`}, 'student', true, now(), now())`,
  );
  if (tierRank !== null)
    await recordPremiumPeriod(database().db, {
      ...{ studentId: id, tierRank, startsAt: at(-60) },
      ...{ endsAt: at(60 * 24 * 30), createdBy: ADMIN_ID },
    });
  return id;
}

type Answer = { readonly number: number; readonly value: string };

/** Takes a Test, minutes after NOW, with these answers, and submits it. */
async function take(studentId: string, testId: string, minutes: number, answers: Answer[]) {
  const started = await startAttempt(database().db, { studentId, testId, at: at(minutes) });
  if (!started.ok) throw new Error(`not started: ${started.reason}`);
  const { attemptId } = started;
  if (answers.length > 0)
    await saveAnswers(database().db, { studentId, attemptId, answers, at: at(minutes + 1) });
  await submitAttempt(database().db, { studentId, attemptId, at: at(minutes + 2) });
  return attemptId;
}

const TASK_1 = [
  "The chart shows how many people used three kinds of transport in one city between 2010 and 2020.",
  "Overall, buses became more popular, while cars were used less. However, trains stayed about the same.",
].join("\n\n");
const TASK_2 = [
  "Some people think that cities should ban private cars from their centres. I partly agree with this view.",
  "Firstly, fewer cars would mean cleaner air. For example, many children in large cities suffer from asthma.",
].join("\n\n");

function markingDeps(): MarkingDeps {
  const fake = fakeAiProvider();
  fake.answerWith((question) => !/-(8|9)/.test(question.id));
  let providerClock = 0;
  return {
    db: database().db,
    provider: { connect: fake.connect, sealingKey: SEALING_KEY, now: () => (providerClock += 600) },
    now: () => at(200),
    sleep: () => Promise.resolve(),
    mailReady: () => Promise.resolve(),
    otherBands: () => Promise.resolve({ reading: null, listening: null }),
    markAgain: () => Promise.resolve(),
  };
}

/** A Writing Module Mock submitted and marked by the fake AI Provider. */
async function markedWriting(studentId: string, minutes: number): Promise<string> {
  const attemptId = await take(studentId, ids.writing, minutes, [
    { number: 1, value: TASK_1 },
    { number: 2, value: TASK_2 },
  ]);
  const markingIds = await askForMarking(database().db, { studentId, attemptId }, at(minutes + 2));
  const job = markWritingJob(markingDeps());
  for (const markingId of markingIds)
    await job.handle(MARK_WRITING.envelope({ markingId }, CORRELATION_ID), memoryLogger().logger);
  return attemptId;
}

beforeAll(async () => {
  await database().db.execute(
    sql`INSERT INTO users (id, name, email, role, active, created_at, updated_at)
        VALUES (${ADMIN_ID}, 'Admin', ${`${ADMIN_ID}@example.com`}, 'admin', true, now(), now())`,
  );
  ids.express = await published("reading-express-rooftop-gardens");
  ids.module = await published("module");
  ids.writing = await published("writing-module-academic-writing-1");
  ids.writingExpress = await published("writing-express-two-rivers");
  const result = await changeAiProvider(database().db, {
    draft: {
      ...{ provider: "openai", model: "gpt-4o-2024-08-06", callsPerMinute: "60" },
      newKey: "sk-test-0123456789abcdefWXYZ",
    },
    admin: { id: ADMIN_ID, name: "Admin" },
    seal: (plain) => sealSecret(plain, SEALING_KEY),
  });
  if (!result.ok) throw new Error("provider not saved");
});

beforeEach(async () => {
  await changeSetting(database().db, {
    key: "tiers",
    value: STARTING_SETTINGS.tiers,
    admin: { id: ADMIN_ID, name: "Admin" },
  });
});

const list = (
  studentId: string,
  kind: ResultsPageInput["kind"],
  more: Partial<ResultsPageInput> = {},
  when = at(1000),
) => resultsPage(database().db, { studentId, kind, module: null, page: 1, ...more }, when);

describe("the Results lists (ticket 34)", () => {
  it("are empty for a new Student, and an Attempt still running is not a Result", async () => {
    const student = await addStudent(null);
    await startAttempt(database().db, { studentId: student, testId: ids.express, at: NOW });
    expect(await list(student, "express", {}, at(1))).toEqual({
      ...{ total: 0, page: 1, pages: 1 },
      rows: [],
    });
  });

  it("list every Express Mock newest first, a Test taken twice twice, each with its score", async () => {
    const student = await addStudent(null);
    const first = await take(student, ids.express, 0, [{ number: 1, value: "TRUE" }]);
    const second = await take(student, ids.express, 10, [
      { number: 1, value: "TRUE" },
      { number: 2, value: "FALSE" },
    ]);
    const shown = await list(student, "express");
    expect(shown.total).toBe(2);
    expect(shown.rows).toEqual([
      {
        ...{ attemptId: second, title: "Rooftop gardens", module: "reading", kind: "express" },
        ...{
          submittedAt: at(12),
          secondsTaken: 120,
          figure: { kind: "score", right: 2, total: 5 },
          attempt: { number: 2, of: 2 },
        },
      },
      expect.objectContaining({
        attemptId: first,
        figure: { kind: "score", right: 1, total: 5 },
        attempt: { number: 1, of: 2 },
      }),
    ]);
    expect((await list(student, "module")).rows).toEqual([]);
  });

  it("filter by Module, for both kinds", async () => {
    const student = await addStudent(null);
    await take(student, ids.express, 0, []);
    await take(student, ids.writingExpress, 10, [{ number: 1, value: TASK_1 }]);
    await take(student, ids.express, 20, []);
    const modules = async (module: ResultsPageInput["module"]) =>
      (await list(student, "express", { module })).rows.map((row) => row.module);
    expect(await modules(null)).toEqual(["reading", "writing", "reading"]);
    expect(await modules("reading")).toEqual(["reading", "reading"]);
    expect(await modules("writing")).toEqual(["writing"]);
    expect(await modules("listening")).toEqual([]);
  });

  it("show a Writing Express Mock with its Model Answer and no score", async () => {
    const student = await addStudent(null);
    await take(student, ids.writingExpress, 0, [{ number: 1, value: TASK_1 }]);
    const [row] = (await list(student, "express")).rows;
    expect(row?.figure).toEqual({ kind: "model-answer" });
  });

  it("show a Module Mock's estimated Band Score, or its score when the Tier's Result had none", async () => {
    const student = await addStudent(1);
    await take(
      student,
      ids.module,
      0,
      range(1, 30).map((number) => ({ number, value: "B" })),
    );
    const tiers = structuredClone(STARTING_SETTINGS.tiers);
    tiers[1].result = { bandScore: false, explanations: false, writingMarking: "none" };
    const changed = await changeSetting(database().db, {
      ...{ key: "tiers", value: tiers },
      admin: { id: ADMIN_ID, name: "Admin" },
    });
    expect(changed).toMatchObject({ ok: true });
    await take(student, ids.module, 70, []);
    const rows = (await list(student, "module")).rows.map((row) => row.figure);
    expect(rows[0]).toEqual({ kind: "score", right: 0, total: 40 });
    expect(rows[1]).toMatchObject({ kind: "band" });
  });

  it("show a Writing Marking being prepared as such, then its band once ready", async () => {
    const student = await addStudent(1);
    const waiting = await take(student, ids.writing, 0, [{ number: 1, value: TASK_1 }]);
    await askForMarking(database().db, { studentId: student, attemptId: waiting }, at(2));
    expect((await list(student, "module", {}, at(3))).rows[0]?.figure).toEqual({
      kind: "marking",
      state: "preparing",
    });
    expect((await list(student, "module", {}, at(3 + 60 * 24))).rows[0]?.figure).toEqual({
      kind: "marking",
      state: "delayed",
    });
    await markedWriting(student, 70);
    const rows = (await list(student, "module", { module: "writing" }, at(300))).rows;
    expect(rows.map((row) => row.figure)).toEqual([
      { kind: "band", band: 6 },
      { kind: "marking", state: "delayed" },
    ]);
  });

  it("show a Writing Module Mock without Marking on its Tier with its Model Answer", async () => {
    const tiers = structuredClone(STARTING_SETTINGS.tiers);
    tiers[1].result = { ...tiers[1].result, writingMarking: "none" };
    await changeSetting(database().db, {
      ...{ key: "tiers", value: tiers },
      admin: { id: ADMIN_ID, name: "Admin" },
    });
    const student = await addStudent(1);
    await take(student, ids.writing, 0, [{ number: 1, value: TASK_1 }]);
    expect((await list(student, "module")).rows[0]?.figure).toEqual({ kind: "model-answer" });
  });

  it("come a page at a time; a page past the end shows the last, and nonsense the first", async () => {
    const student = await addStudent(1);
    for (let index = 0; index < RESULTS_PER_PAGE + 2; index += 1)
      await take(student, ids.express, index * 10, []);
    const one = await list(student, "express");
    expect(one).toMatchObject({ total: RESULTS_PER_PAGE + 2, page: 1, pages: 2 });
    expect(one.rows).toHaveLength(RESULTS_PER_PAGE);
    const two = await list(student, "express", { page: 2 });
    expect(two.rows.map((row) => row.submittedAt)).toEqual([at(12), at(2)]);
    expect((await list(student, "express", { page: 99 })).page).toBe(2);
    expect((await list(student, "express", { page: Number.NaN })).page).toBe(1);
    expect((await list(student, "express", { page: -3 })).page).toBe(1);
  });

  it("show as many as asked for a box, newest first (decision 186)", async () => {
    const student = await addStudent(null);
    for (let minutes = 0; minutes < 70; minutes += 10)
      await take(student, ids.express, minutes, []);
    const box = await list(student, "express", { size: 5 });
    expect(box).toMatchObject({ total: 7, page: 1, pages: 2 });
    expect(box.rows.map((row) => row.submittedAt)).toEqual([62, 52, 42, 32, 22].map(at));
  });

  it("search by the Test's title, any case, as text only, a page at a time (decision 186)", async () => {
    const student = await addStudent(null);
    await take(student, ids.express, 0, []);
    await take(student, ids.writingExpress, 10, [{ number: 1, value: TASK_1 }]);
    await take(student, ids.express, 20, []);
    const titles = async (query: string, size = 10, page = 1) =>
      (await list(student, "express", { query, size, page })).rows.map((row) => row.title);
    expect(await titles("ROOFTOP")).toEqual(["Rooftop gardens", "Rooftop gardens"]);
    expect(await titles("rivers")).toEqual(["Two rivers"]);
    expect(await titles("  ")).toHaveLength(3);
    expect(await titles("rooftop", 1, 2)).toEqual(["Rooftop gardens"]);
    expect(await list(student, "express", { query: "rooftop", size: 1 })).toMatchObject({
      total: 2,
      pages: 2,
    });
    for (const odd of ["%", "_", ".*", "' OR 1=1 --", "<script>"])
      expect(await titles(odd)).toEqual([]);
  });

  it("list both kinds together for an Admin's view of a Student (ticket 40, story 184)", async () => {
    const student = await addStudent(1);
    await take(student, ids.express, 0, []);
    await take(student, ids.module, 10, []);
    const both = await list(student, null);
    expect(both.total).toBe(2);
    expect(both.rows.map((row) => row.kind)).toEqual(["module", "express"]);
  });

  it("count each Student's submitted Attempts, for the Students list (ticket 40)", async () => {
    const one = await addStudent(1);
    const other = await addStudent(null);
    const none = await addStudent(null);
    await take(one, ids.express, 0, []);
    await take(one, ids.module, 10, []);
    await take(other, ids.express, 0, []);
    await startAttempt(database().db, { studentId: none, testId: ids.express, at: at(500) });
    const counts = await submittedCounts(database().db, [one, other, none, "x"]);
    expect(counts.get(one)).toBe(2);
    expect(counts.get(other)).toBe(1);
    expect(counts.has(none)).toBe(false);
    expect(await submittedCounts(database().db, [])).toEqual(new Map());
  });

  it("never read another Student's Results", async () => {
    const one = await addStudent(1);
    const other = await addStudent(1);
    await take(other, ids.module, 0, []);
    await take(other, ids.express, 70, []);
    expect((await list(one, "module")).total).toBe(0);
    expect((await list(one, "express")).total).toBe(0);
  });
});
