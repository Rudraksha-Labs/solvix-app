import { randomBytes, randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";

import { NO_FILTER } from "@/lib/forms/progress";
import { sealSecret } from "@/lib/security";
import { zipFiles } from "@/lib/zip";
import { saveGoal } from "@/modules/accounts";
import { saveAnswers, startAttempt, submitAttempt } from "@/modules/attempts";
import type { Uploader } from "@/modules/files";
import { askForMarking, MARK_WRITING, markWritingJob, type MarkingDeps } from "@/modules/marking";
import { recordPremiumPeriod } from "@/modules/premium";
import { importTests, publishTest } from "@/modules/question-bank";
import {
  changeAiProvider,
  changeSetting,
  readSetting,
  STARTING_SETTINGS,
} from "@/modules/settings";
import { freshTestDatabase } from "@tests/support/database";
import { fakeAiProvider } from "@tests/support/fake-ai-provider";
import { fakeStorage } from "@tests/support/fake-storage";
import { formatFolders } from "@tests/support/format-checker";
import { memoryLogger } from "@tests/support/memory-logger";
import { playingVideos } from "@tests/support/videos";

import { progressReport } from "./index";

/**
 * Ticket 36 (stories 141 to 149): the Progress page's report, read from the Student's own
 * Results with the filters applied on the server, the band figures only when the Tier now gives
 * a Band Score (Settings). Against a real PostgreSQL.
 */

const database = freshTestDatabase();
const store = fakeStorage();
const NOW = new Date("2026-12-10T06:00:00Z");
const MINUTE = 60 * 1000;
const DAY_MINUTES = 24 * 60;
const at = (minutes: number): Date => new Date(NOW.getTime() + minutes * MINUTE);
const ADMIN_ID = randomUUID();
const ADMIN = { id: ADMIN_ID, name: "Admin" };
const admin: Uploader = { userId: ADMIN_ID, role: "admin" };
const SEALING_KEY = randomBytes(32);
const CORRELATION_ID = "0b6f1f2e-3c4d-4e5f-8a9b-0c1d2e3f4a5b";

type TierOf = (typeof STARTING_SETTINGS.tiers)[number];

const ids = { express: "", module: "", secondModule: "", writing: "", writingExpress: "" };

const range = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, index) => from + index);

/** A Reading Module Test of 40 Multiple Choice questions, B right every time. */
function moduleTest(title: string): Uint8Array {
  const passages = [range(1, 13), range(14, 26), range(27, 40)].map((numbers, index) => ({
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
  }));
  const test = { format: 2, module: "reading", kind: "module", title, minutes: 60 };
  return new TextEncoder().encode(JSON.stringify({ ...test, reading: { passages } }));
}

function filesOf(name: string): { name: string; bytes: Uint8Array }[] {
  const prefix = `t-${randomUUID()}`;
  if (name.startsWith("module:"))
    return [{ name: `${prefix}/test.json`, bytes: moduleTest(name.slice(7)) }];
  const folder = formatFolders("examples").find((item) => item.name === name);
  if (folder === undefined) throw new Error(`no example ${name}`);
  return Object.entries(folder.files).map(([file, bytes]) => ({
    name: `${prefix}/${file}`,
    bytes,
  }));
}

async function published(name: string): Promise<string> {
  const files = filesOf(name);
  const report = await importTests(database().db, store.storage, {
    ...{ admin, zip: zipFiles(files), sourceName: "tests.zip" },
    ...{ checkVideo: playingVideos, at: NOW },
  });
  const id = report.tests[0]?.testId;
  if (typeof id !== "string") throw new Error("not imported");
  const result = await publishTest(database().db, { adminId: ADMIN_ID, testId: id, at: NOW });
  if (!result.ok) throw new Error("not published");
  return id;
}

async function addStudent(tierRank: 1 | 2 | null): Promise<string> {
  const id = randomUUID();
  await database().db.execute(
    sql`INSERT INTO users (id, name, email, role, active, created_at, updated_at)
        VALUES (${id}, 'Asha Gurung', ${`asha-${id}@example.com`}, 'student', true, now(), now())`,
  );
  if (tierRank !== null)
    await recordPremiumPeriod(database().db, {
      ...{ studentId: id, tierRank, startsAt: at(-60) },
      ...{ endsAt: at(DAY_MINUTES * 90), createdBy: ADMIN_ID },
    });
  return id;
}

type Answer = { readonly number: number; readonly value: string };

/** Takes a Test, minutes after NOW, with these answers, and submits it. */
async function take(
  studentId: string,
  testId: string,
  minutes: number,
  answers: Answer[] = [],
): Promise<string> {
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

function markingDeps(minutes: number): MarkingDeps {
  const fake = fakeAiProvider();
  fake.answerWith((question) => !/-(8|9)/.test(question.id));
  let providerClock = 0;
  return {
    db: database().db,
    provider: { connect: fake.connect, sealingKey: SEALING_KEY, now: () => (providerClock += 600) },
    now: () => at(minutes + 10),
    sleep: () => Promise.resolve(),
    mailReady: () => Promise.resolve(),
    otherBands: () => Promise.resolve({ reading: null, listening: null }),
    markAgain: () => Promise.resolve(),
  };
}

async function markedWriting(studentId: string, minutes: number): Promise<string> {
  const attemptId = await take(studentId, ids.writing, minutes, [
    { number: 1, value: TASK_1 },
    { number: 2, value: TASK_2 },
  ]);
  const markingIds = await askForMarking(database().db, { studentId, attemptId }, at(minutes + 2));
  const job = markWritingJob(markingDeps(minutes));
  for (const markingId of markingIds)
    await job.handle(MARK_WRITING.envelope({ markingId }, CORRELATION_ID), memoryLogger().logger);
  return attemptId;
}

async function setTiers(change: (tier: TierOf, rank: number) => TierOf): Promise<void> {
  const { db } = database();
  const tiers = await readSetting(db, "tiers");
  const value = tiers.map((tier, rank) => change(tier, rank));
  expect((await changeSetting(db, { key: "tiers", value, admin: ADMIN })).ok).toBe(true);
}

const report = (studentId: string, minutes: number, filter = NO_FILTER) =>
  progressReport(database().db, { studentId, filter, at: at(minutes) });

beforeAll(async () => {
  await database().db.execute(
    sql`INSERT INTO users (id, name, email, role, active, created_at, updated_at)
        VALUES (${ADMIN_ID}, 'Admin', ${`${ADMIN_ID}@example.com`}, 'admin', true, now(), now())`,
  );
  ids.express = await published("reading-express-rooftop-gardens");
  ids.module = await published("module:Market towns");
  ids.secondModule = await published("module:River ports");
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
    key: "tiers",
    value: STARTING_SETTINGS.tiers,
    admin: ADMIN,
  });
});

describe("a new Student's Progress", () => {
  it("is empty, offers the first Express Mock and has no Goal yet", async () => {
    const student = await addStudent(null);
    await startAttempt(database().db, { studentId: student, testId: ids.express, at: NOW });
    const shown = await report(student, 1);
    expect(shown.empty).toBe(true);
    expect(shown.firstMock?.kind).toBe("express");
    expect([ids.express, ids.writingExpress]).toContain(shown.firstMock?.id);
    expect(shown.goal).toEqual({ targetBand: null, examDate: null, daysLeft: null });
    expect(shown.weeks).toEqual([]);
    expect(shown.totals.tests).toBe(0);
  });

  it("shows the Goal kept in Settings, with the days left in Nepal time", async () => {
    const student = await addStudent(null);
    const examDate = new Date(Date.now() + 40 * DAY_MINUTES * MINUTE).toISOString().slice(0, 10);
    expect((await saveGoal(database().db, student, { targetBand: "7.0", examDate })).ok).toBe(true);
    const shown = await progressReport(database().db, {
      ...{ studentId: student, filter: NO_FILTER },
      at: new Date(`${examDate}T00:00:00Z`),
    });
    expect(shown.goal).toEqual({ targetBand: 7, examDate, daysLeft: 0 });
    const earlier = await progressReport(database().db, {
      ...{ studentId: student, filter: NO_FILTER },
      at: new Date(Date.parse(`${examDate}T00:00:00Z`) - 10 * DAY_MINUTES * MINUTE),
    });
    expect(earlier.goal.daysLeft).toBe(10);
  });
});

describe("on Basic, with no Band Score", () => {
  it("has Express Mock scores and totals, and sends no band figure", async () => {
    const student = await addStudent(null);
    await take(student, ids.express, 0, [{ number: 1, value: "TRUE" }]);
    await take(student, ids.writingExpress, 10);
    const shown = await report(student, 20);
    expect(shown.empty).toBe(false);
    expect(shown.bands).toBe(false);
    expect(shown.bandComesWith).toBe("Plus");
    expect(shown.tierName).toBe("Basic");
    expect(shown.scores.map((point) => [point.module, point.figure])).toEqual([
      ["reading", { right: 1, total: 5 }],
      ["writing", null],
    ]);
    expect(shown).toMatchObject({ overall: null, standing: [], points: [], types: [] });
    expect(shown.criteria).toBeNull();
    expect(shown.totals).toMatchObject({ tests: 2, express: 2, module: 0, best: null });
    expect(shown.next.map((offer) => [offer.step.module, offer.test?.kind ?? null])).toEqual([
      ["reading", "express"],
      ["listening", null],
      ["writing", "express"],
    ]);
  });

  it("follows the Settings: a Band Score on Basic opens the band figures at once", async () => {
    const student = await addStudent(null);
    await take(student, ids.express, 0, [{ number: 1, value: "TRUE" }]);
    await setTiers((tier, rank) =>
      rank === 0 ? { ...tier, name: "Free", result: { ...tier.result, bandScore: true } } : tier,
    );
    const shown = await report(student, 10);
    expect(shown.bands).toBe(true);
    expect(shown.bandComesWith).toBe("Free");
    expect(shown.types.length).toBeGreaterThan(0);
    expect(shown.types.every((row) => row.module === "reading")).toBe(true);
  });
});

describe("on Plus, with Band Scores", () => {
  it("has bands over time, where each Module stands, the overall estimate and Question Types", async () => {
    const student = await addStudent(1);
    await take(student, ids.module, 0);
    await take(student, ids.module, DAY_MINUTES * 20, [
      ...range(1, 30).map((number) => ({ number, value: "B" })),
    ]);
    await take(student, ids.express, DAY_MINUTES * 20 + 100, [{ number: 1, value: "TRUE" }]);
    const shown = await report(student, DAY_MINUTES * 21);
    expect(shown.bands).toBe(true);
    expect(shown.points).toHaveLength(2);
    expect(shown.points.every((point) => point.module === "reading")).toBe(true);
    expect(shown.standing).toEqual([expect.objectContaining({ module: "reading", mocks: 2 })]);
    expect(shown.overall?.modules).toEqual(["reading"]);
    expect(shown.overall?.band).toBe(shown.standing[0]?.now);
    const asked = shown.types.reduce((sum, row) => sum + row.total, 0);
    expect(asked).toBe(80 + 5);
    expect(shown.totals).toMatchObject({ tests: 3, express: 1, module: 2 });
    expect(shown.weeks.reduce((sum, week) => sum + week.express + week.module, 0)).toBe(3);
  });

  it("applies the filters on the server: Module, kind and period", async () => {
    const student = await addStudent(1);
    await take(student, ids.module, 0);
    await take(student, ids.express, 10);
    await take(student, ids.module, DAY_MINUTES * 20);
    const later = DAY_MINUTES * 21;
    const week = await report(student, later, { ...NO_FILTER, period: "7" });
    expect(week.points).toHaveLength(1);
    expect(week.weeks.length).toBeLessThanOrEqual(2);
    expect(week.standing[0]?.mocks).toBe(2);
    const express = await report(student, later, { ...NO_FILTER, kind: "express" });
    expect(express.points).toEqual([]);
    expect(express.scores).toHaveLength(1);
    expect(express.weeks.reduce((sum, item) => sum + item.module, 0)).toBe(0);
    const writing = await report(student, later, { ...NO_FILTER, module: "writing" });
    expect(writing).toMatchObject({ points: [], standing: [], types: [] });
    expect(writing.next.map((offer) => offer.step.module)).toEqual(["writing"]);
    expect(writing.totals.tests).toBe(3);
  });

  it("offers a Test not taken yet first, of the kind the Tier gives", async () => {
    const student = await addStudent(1);
    await take(student, ids.module, 0);
    const shown = await report(student, 10, { ...NO_FILTER, module: "reading" });
    expect(shown.next[0]?.test?.id).toBe(ids.secondModule);
  });

  it("gives Writing its Marking's band and the four Criteria once marked", async () => {
    const student = await addStudent(2);
    await markedWriting(student, 0);
    const shown = await report(student, 100);
    expect(shown.points).toEqual([expect.objectContaining({ module: "writing", band: 6 })]);
    expect(shown.criteria).toHaveLength(4);
    expect(shown.next[0]?.step.module).not.toBe("writing");
  });

  it("never reads another Student's Results", async () => {
    const one = await addStudent(1);
    const other = await addStudent(1);
    await take(other, ids.module, 0);
    const shown = await report(one, 10);
    expect(shown.empty).toBe(true);
    expect(shown).toMatchObject({ points: [], scores: [], weeks: [] });
  });
});
