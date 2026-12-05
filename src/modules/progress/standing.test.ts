import { randomBytes, randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";

import { sealSecret } from "@/lib/security";
import { zipFiles } from "@/lib/zip";
import { saveAnswers, startAttempt, submitAttempt } from "@/modules/attempts";
import type { Uploader } from "@/modules/files";
import { askForMarking, MARK_WRITING, markWritingJob, type MarkingDeps } from "@/modules/marking";
import { recordPremiumPeriod } from "@/modules/premium";
import { importTests, publishTest } from "@/modules/question-bank";
import { changeAiProvider } from "@/modules/settings";
import { freshTestDatabase } from "@tests/support/database";
import { fakeAiProvider } from "@tests/support/fake-ai-provider";
import { fakeStorage } from "@tests/support/fake-storage";
import { formatFolders } from "@tests/support/format-checker";
import { memoryLogger } from "@tests/support/memory-logger";
import { playingVideos } from "@tests/support/videos";

import { moduleStanding, standingFrom, type StandingResult } from "./index";

/**
 * Ticket 33 (stories 36 and 37): where a Student stands in each Module, from their own Results
 * only: the newest Result's kind and figure, the newest Band Score and the one before (a Writing
 * band from its Marking), and which Tests were taken. Against a real PostgreSQL.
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

const ids = { express: "", module: "", writing: "" };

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

describe("where a Student stands in each Module (ticket 33)", () => {
  it("is empty for a Student with no Results, and a running Attempt counts for nothing", async () => {
    const student = await addStudent(null);
    await startAttempt(database().db, { studentId: student, testId: ids.express, at: NOW });
    const standing = await moduleStanding(database().db, student, at(1));
    expect(standing.modules).toEqual([]);
    expect(standing.taken.size).toBe(0);
  });

  it("on Basic: the newest Express Mock's right of total, with no Band Score", async () => {
    const student = await addStudent(null);
    await take(student, ids.express, 0, [{ number: 1, value: "TRUE" }]);
    await take(student, ids.express, 10, [
      { number: 1, value: "TRUE" },
      { number: 2, value: "FALSE" },
      { number: 3, value: "NOT GIVEN" },
    ]);
    const standing = await moduleStanding(database().db, student, at(20));
    expect(standing.modules).toEqual([
      {
        ...{ module: "reading", kind: "express", figure: { right: 3, total: 5 } },
        ...{ band: null, previousBand: null },
      },
    ]);
    expect(standing.taken.get(ids.express)?.times).toBe(2);
  });

  it("on Plus: the newest Band Score and the one before, kept after a newer Express Mock", async () => {
    const student = await addStudent(1);
    await take(student, ids.module, 0, []);
    await take(
      student,
      ids.module,
      70,
      range(1, 30).map((number) => ({ number, value: "B" })),
    );
    await take(student, ids.express, 140, [{ number: 1, value: "TRUE" }]);
    const [reading] = (await moduleStanding(database().db, student, at(150))).modules;
    expect(reading?.kind).toBe("express");
    expect(reading?.figure).toEqual({ right: 1, total: 5 });
    expect(reading?.band).not.toBeNull();
    expect(reading?.previousBand).toBe(0);
    expect(reading?.band).toBeGreaterThan(reading?.previousBand ?? 0);
  });

  it("gives Writing its Marking's band once ready, and none while it is being prepared", async () => {
    const student = await addStudent(1);
    const waiting = await take(student, ids.writing, 0, [{ number: 1, value: TASK_1 }]);
    await askForMarking(database().db, { studentId: student, attemptId: waiting }, at(2));
    const before = await moduleStanding(database().db, student, at(3));
    expect(before.modules).toEqual([
      { module: "writing", kind: "module", figure: null, band: null, previousBand: null },
    ]);
    await markedWriting(student, 70);
    const after = await moduleStanding(database().db, student, at(300));
    expect(after.modules[0]?.band).toBe(6);
  });

  it("never reads another Student's Results", async () => {
    const one = await addStudent(1);
    const other = await addStudent(1);
    await take(other, ids.module, 0, []);
    const standing = await moduleStanding(database().db, one, at(100));
    expect(standing.modules).toEqual([]);
    expect(standing.taken.size).toBe(0);
  });
});

describe("standing from Results (pure)", () => {
  const result = (overrides: Partial<StandingResult>): StandingResult => ({
    ...{ module: "reading", kind: "module", figure: { right: 20, total: 40 }, band: 6 },
    ...overrides,
  });

  it("keeps the Modules in their order, each with its newest Result and two newest bands", () => {
    expect(
      standingFrom([
        result({ module: "listening", band: 7 }),
        result({ kind: "express", figure: { right: 4, total: 5 }, band: null }),
        result({ band: 6.5 }),
        result({ band: 5 }),
        result({ band: 4 }),
        result({ module: "writing", figure: null, band: null }),
      ]),
    ).toEqual([
      {
        ...{ module: "reading", kind: "express", figure: { right: 4, total: 5 } },
        ...{ band: 6.5, previousBand: 5 },
      },
      {
        ...{ module: "listening", kind: "module", figure: { right: 20, total: 40 } },
        ...{ band: 7, previousBand: null },
      },
      { module: "writing", kind: "module", figure: null, band: null, previousBand: null },
    ]);
  });
});
