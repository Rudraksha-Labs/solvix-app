import { randomBytes, randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";

import { sealSecret } from "@/lib/security";
import { zipFiles } from "@/lib/zip";
import { saveAnswers, startAttempt, submitAttempt } from "@/modules/attempts";
import { monthlyAllowance } from "@/modules/entitlements";
import type { Uploader } from "@/modules/files";
import { askForMarking, MARK_WRITING, markWritingJob, type MarkingDeps } from "@/modules/marking";
import { recordPremiumPeriod } from "@/modules/premium";
import { importTests, publishTest, saveTestContent } from "@/modules/question-bank";
import { changeAiProvider, changeSetting, STARTING_SETTINGS } from "@/modules/settings";
import { freshTestDatabase } from "@tests/support/database";
import { fakeAiProvider } from "@tests/support/fake-ai-provider";
import { fakeStorage } from "@tests/support/fake-storage";
import { formatFolders } from "@tests/support/format-checker";
import { memoryLogger } from "@tests/support/memory-logger";
import { playingVideos } from "@tests/support/videos";

import { attemptResult, resultHistory, resultsPage, testHistory } from "./index";

/**
 * Ticket 35 (stories 64 to 66, 70, 137 and 140; decision 123): a retake is an ordinary Attempt
 * with its own Result; from the Student's own Results only, how many times a Test was taken, the
 * attempt number of each Result, the last score, and the comparison of a Result with the one
 * before on the same Test. Against a real PostgreSQL.
 */

const database = freshTestDatabase();
const store = fakeStorage();
const NOW = new Date("2026-12-10T06:00:00Z");
const MINUTE = 60 * 1000;
const at = (minutes: number): Date => new Date(NOW.getTime() + minutes * MINUTE);
const ADMIN_ID = randomUUID();
const ADMIN = { id: ADMIN_ID, name: "Admin" };
const admin: Uploader = { userId: ADMIN_ID, role: "admin" };
const SEALING_KEY = randomBytes(32);
const CORRELATION_ID = "0b6f1f2e-3c4d-4e5f-8a9b-0c1d2e3f4a5b";

const ids = { express: "", module: "", writing: "", writingExpress: "" };

const range = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, index) => from + index);

const choices = (numbers: readonly number[], answer: string) =>
  numbers.map((number) => ({
    number,
    prompt: `What was the town (${String(number)})?`,
    options: [
      { id: "A", text: "A port" },
      { id: "B", text: "A market town" },
      { id: "C", text: "A pass" },
    ],
    answers: [answer],
  }));

/** A Reading Module Test of 40 Multiple Choice questions, all answered `answer`. */
const moduleTest = (title: string, answer: string) => ({
  ...{ format: 2, module: "reading", kind: "module", title, minutes: 60 },
  reading: {
    passages: [range(1, 13), range(14, 26), range(27, 40)].map((numbers, index) => ({
      title: `Part ${String(index + 1)}`,
      paragraphs: [{ letter: "A", text: "It was a market town." }],
      groups: [
        {
          type: "multiple_choice",
          instruction: "Choose the correct letter, A, B or C.",
          questions: choices(numbers, answer),
        },
      ],
    })),
  },
});

function filesOf(name: string): { name: string; bytes: Uint8Array }[] {
  const prefix = `t-${randomUUID()}`;
  if (name === "module") {
    const bytes = new TextEncoder().encode(JSON.stringify(moduleTest("Market towns", "B")));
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

const right = (count: number): Answer[] =>
  ["TRUE", "FALSE", "NOT GIVEN", "neighbours", "inspection"]
    .slice(0, count)
    .map((value, index) => ({ number: index + 1, value }));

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

async function writingTaken(studentId: string, minutes: number, marked: boolean) {
  const attemptId = await take(studentId, ids.writing, minutes, [
    { number: 1, value: TASK_1 },
    { number: 2, value: TASK_2 },
  ]);
  const markingIds = await askForMarking(database().db, { studentId, attemptId }, at(minutes + 2));
  if (!marked) return attemptId;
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
    admin: ADMIN,
    seal: (plain) => sealSecret(plain, SEALING_KEY),
  });
  if (!result.ok) throw new Error("provider not saved");
});

beforeEach(async () => {
  await changeSetting(database().db, {
    ...{ key: "tiers", value: STARTING_SETTINGS.tiers },
    admin: ADMIN,
  });
});

const historyOf = (studentId: string, attemptId: string, when = at(1000)) =>
  resultHistory(database().db, { studentId, attemptId }, when);

describe("a retake (ticket 35)", () => {
  it("is an ordinary Attempt: it uses the allowance and leaves the earlier Result unchanged", async () => {
    const student = await addStudent(null);
    const first = await take(student, ids.express, 0, right(3));
    const before = await attemptResult(database().db, { studentId: student, attemptId: first });
    const leftAt = async (minutes: number) =>
      (await monthlyAllowance(database().db, student, at(minutes))).kinds.find(
        (line) => line.kind === "express",
      )?.left;
    const left = await leftAt(5);
    await take(student, ids.express, 10, right(5));
    expect(await leftAt(15)).toBe((left ?? 0) - 1);
    expect(await attemptResult(database().db, { studentId: student, attemptId: first })).toEqual(
      before,
    );
  });

  it("is refused with the usual answer when none is left this month", async () => {
    const tiers = structuredClone(STARTING_SETTINGS.tiers);
    tiers[0].allowance = { ...tiers[0].allowance, express: 1 };
    await changeSetting(database().db, { key: "tiers", value: tiers, admin: ADMIN });
    const student = await addStudent(null);
    await take(student, ids.express, 0, []);
    expect(
      await startAttempt(database().db, { studentId: student, testId: ids.express, at: at(10) }),
    ).toMatchObject({ ok: false, reason: "none-left" });
  });

  it("opens each Attempt's own Test Version after the Test was edited", async () => {
    const student = await addStudent(1);
    const first = await take(student, ids.module, 0, []);
    const saved = await saveTestContent(database().db, {
      ...{ adminId: ADMIN_ID, testId: ids.module, at: at(50) },
      content: moduleTest("Market towns, revised", "A"),
    });
    expect(saved.ok).toBe(true);
    const second = await take(student, ids.module, 70, []);
    const titleOf = async (attemptId: string) => {
      const result = await attemptResult(database().db, { studentId: student, attemptId });
      return result?.state === "submitted" ? result.title : null;
    };
    expect(await titleOf(first)).toBe("Market towns");
    expect(await titleOf(second)).toBe("Market towns, revised");
    // Put the Test back as the other tests expect it.
    await saveTestContent(database().db, {
      ...{ adminId: ADMIN_ID, testId: ids.module, at: at(80) },
      content: moduleTest("Market towns", "B"),
    });
  });
});

describe("the history of one Result (ticket 35)", () => {
  it("has no comparison the first time, then compares with the time before", async () => {
    const student = await addStudent(null);
    const first = await take(student, ids.express, 0, right(3));
    expect(await historyOf(student, first)).toEqual({
      ...{ testId: ids.express, times: 1, number: 1 },
      comparison: null,
    });
    const second = await take(student, ids.express, 10, right(5));
    expect(await historyOf(student, second)).toEqual({
      ...{ testId: ids.express, times: 2, number: 2 },
      comparison: {
        ...{ state: "compared", trend: "better", beforeAt: at(2) },
        before: { kind: "score", right: 3, total: 5 },
        now: { kind: "score", right: 5, total: 5 },
      },
    });
    expect(await historyOf(student, first)).toMatchObject({
      times: 2,
      number: 1,
      comparison: null,
    });
  });

  it("compares a Result with the one just before it, not the newest", async () => {
    const student = await addStudent(null);
    await take(student, ids.express, 0, right(1));
    const second = await take(student, ids.express, 10, right(4));
    await take(student, ids.express, 20, right(2));
    expect(await historyOf(student, second)).toMatchObject({
      ...{ times: 3, number: 2 },
      comparison: { trend: "better", before: { right: 1 }, now: { right: 4 } },
    });
  });

  it("compares Band Scores where both Results show one", async () => {
    const student = await addStudent(1);
    await take(
      student,
      ids.module,
      0,
      range(1, 30).map((number) => ({ number, value: "B" })),
    );
    const second = await take(
      student,
      ids.module,
      70,
      range(1, 20).map((number) => ({ number, value: "B" })),
    );
    expect((await historyOf(student, second))?.comparison).toMatchObject({
      ...{ state: "compared", trend: "lower" },
      before: { kind: "band" },
      now: { kind: "band" },
    });
  });

  it("compares the scores when one Result has no band (the Settings changed)", async () => {
    const student = await addStudent(1);
    await take(
      student,
      ids.module,
      0,
      range(1, 30).map((number) => ({ number, value: "B" })),
    );
    const tiers = structuredClone(STARTING_SETTINGS.tiers);
    tiers[1].result = { bandScore: false, explanations: false, writingMarking: "none" };
    await changeSetting(database().db, { key: "tiers", value: tiers, admin: ADMIN });
    const second = await take(student, ids.module, 70, []);
    expect((await historyOf(student, second))?.comparison).toMatchObject({
      ...{ state: "compared", trend: "lower" },
      before: { kind: "score", right: 30, total: 40 },
      now: { kind: "score", right: 0, total: 40 },
    });
  });

  it("says only how many times for a Writing Express Mock", async () => {
    const student = await addStudent(null);
    await take(student, ids.writingExpress, 0, [{ number: 1, value: TASK_1 }]);
    const second = await take(student, ids.writingExpress, 10, [{ number: 1, value: TASK_2 }]);
    expect(await historyOf(student, second)).toMatchObject({
      ...{ times: 2, number: 2 },
      comparison: { state: "times-only" },
    });
  });

  it("waits for a Writing Module Mock's band, then compares", async () => {
    const student = await addStudent(1);
    await writingTaken(student, 0, true);
    const second = await writingTaken(student, 70, false);
    expect((await historyOf(student, second, at(80)))?.comparison).toEqual({ state: "pending" });
    const job = markWritingJob(markingDeps());
    const markingIds = await askForMarking(
      database().db,
      { studentId: student, attemptId: second },
      at(80),
    );
    for (const markingId of markingIds)
      await job.handle(MARK_WRITING.envelope({ markingId }, CORRELATION_ID), memoryLogger().logger);
    expect((await historyOf(student, second, at(300)))?.comparison).toMatchObject({
      ...{ state: "compared", trend: "same" },
      before: { kind: "band", band: 6 },
      now: { kind: "band", band: 6 },
    });
  });

  it("is not found for another Student's Result, a running Attempt or an unknown one", async () => {
    const student = await addStudent(null);
    const other = await addStudent(null);
    const mine = await take(student, ids.express, 0, right(2));
    await take(other, ids.express, 10, right(5));
    expect(await historyOf(other, mine)).toBeNull();
    expect(await historyOf(student, randomUUID())).toBeNull();
    expect(await historyOf(student, "nonsense")).toBeNull();
    const running = await startAttempt(database().db, {
      ...{ studentId: student, testId: ids.express },
      at: at(20),
    });
    if (!running.ok) throw new Error("not started");
    expect(await historyOf(student, running.attemptId, at(21))).toBeNull();
    // The other Student's Attempt on the same Test is never counted.
    expect(await historyOf(student, mine)).toMatchObject({ times: 1, comparison: null });
  });
});

describe("a Test's history for its start page (ticket 35)", () => {
  const historyFor = (studentId: string, testId: string) =>
    testHistory(database().db, { studentId, testId }, at(1000));

  it("is null before the Test is taken, then how many times and the last score", async () => {
    const student = await addStudent(null);
    expect(await historyFor(student, ids.express)).toBeNull();
    await take(student, ids.express, 0, right(4));
    await take(student, ids.express, 10, right(2));
    expect(await historyFor(student, ids.express)).toEqual({
      times: 2,
      last: { kind: "score", right: 2, total: 5 },
    });
  });

  it("gives the band where the last Result shows one, and none for a Writing Express Mock", async () => {
    const student = await addStudent(1);
    await take(
      student,
      ids.module,
      0,
      range(1, 30).map((number) => ({ number, value: "B" })),
    );
    expect((await historyFor(student, ids.module))?.last).toMatchObject({ kind: "band" });
    await take(student, ids.writingExpress, 10, [{ number: 1, value: TASK_1 }]);
    expect(await historyFor(student, ids.writingExpress)).toEqual({ times: 1, last: null });
  });

  it("never counts another Student's Attempts", async () => {
    const student = await addStudent(null);
    const other = await addStudent(null);
    await take(other, ids.express, 0, right(5));
    expect(await historyFor(student, ids.express)).toBeNull();
    expect(await historyFor(student, "nonsense")).toBeNull();
  });
});

describe("the Results list's attempt numbers (ticket 35)", () => {
  it("says attempt N of M on every Result of a Test taken more than once", async () => {
    const student = await addStudent(null);
    const taken = [
      await take(student, ids.express, 0, []),
      await take(student, ids.writingExpress, 10, [{ number: 1, value: TASK_1 }]),
      await take(student, ids.express, 20, []),
    ];
    await take(await addStudent(null), ids.express, 30, []);
    const shown = await resultsPage(
      database().db,
      { studentId: student, kind: "express", module: null, page: 1 },
      at(1000),
    );
    expect(shown.rows.map((row) => [row.attemptId, row.attempt])).toEqual([
      [taken[2], { number: 2, of: 2 }],
      [taken[1], null],
      [taken[0], { number: 1, of: 2 }],
    ]);
  });
});
