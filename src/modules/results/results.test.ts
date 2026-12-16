import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";

import { zipFiles } from "@/lib/zip";
import { saveAnswers, startAttempt, submitAttempt } from "@/modules/attempts";
import type { Uploader } from "@/modules/files";
import { premiumEndingsJob, recordPremiumPeriod, recordTrial, tierAt } from "@/modules/premium";
import { importTests, publishTest, saveTestContent } from "@/modules/question-bank";
import { changeSetting, STARTING_SETTINGS } from "@/modules/settings";
import { freshTestDatabase } from "@tests/support/database";
import { fakeStorage } from "@tests/support/fake-storage";
import { memoryLogger } from "@tests/support/memory-logger";

import { attemptResult, latestModuleBands, takenTests, type ReadingResult } from "./index";
import { playingVideos } from "@tests/support/videos";

/**
 * Ticket 23 (stories 118 to 126, 135, 136, 138 and 273): a Result follows the spec's table
 * "What a Result shows, by Tier and kind", read from the entitlement copied at the start and the
 * Test Kind, never the Student's Tier today. Through the module's interface, against a real
 * PostgreSQL, with the clock injected.
 */

const database = freshTestDatabase();
const NOW = new Date("2026-12-10T06:00:00Z");
const MINUTE = 60 * 1000;
const at = (minutes: number): Date => new Date(NOW.getTime() + minutes * MINUTE);
const ADMIN_ID = randomUUID();
const ADMIN = { id: ADMIN_ID, name: "Admin" };
const admin: Uploader = { userId: ADMIN_ID, role: "admin" };

const OPTIONS = [
  { id: "A", text: "A busy port", whyNot: "The port is mentioned, but it closed long ago." },
  { id: "B", text: "A market town" },
  { id: "C", text: "A mountain pass" },
];

/** A Multiple Choice question with an explanation; option A has a reason it is wrong. */
const choice = (number: number) => ({
  number,
  prompt: `What was the town in question ${String(number)}?`,
  options: OPTIONS,
  answers: ["B"],
  explanation: "The passage calls it a market town.",
  source: "B",
});

/** True / False / Not Given: a reason for FALSE only on question 14; no explanation on 15. */
const fixed = (number: number) => ({
  number,
  prompt: `The market opened every day (${String(number)}).`,
  answers: ["NOT GIVEN"],
  ...(number === 14 ? { whyNot: { FALSE: "The passage never says how often it opened." } } : {}),
  ...(number === 15 ? {} : { explanation: "Days are not mentioned." }),
  ...(number === 15 || number === 16 ? {} : { source: "A" }),
});

const gap = (number: number) => ({
  number,
  prompt: `Traders sold ____ (${String(number)}).`,
  answers: ["(fresh) fish"],
  ...(number === 27 ? { explanation: "Fresh fish came from the coast.", source: "C" } : {}),
});

const paragraphs = [
  { letter: "A", text: "The market grew over many years." },
  { letter: "B", text: "It was a market town." },
  { letter: "C", text: "Fresh fish came from the coast." },
];

const passage = <G>(title: string, groups: readonly G[]) => ({ title, paragraphs, groups });
const range = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, index) => from + index);

/** A Reading Module Test of 40 questions: Multiple Choice, True / False / Not Given and gaps. */
const MODULE_TEST = {
  format: 2,
  module: "reading",
  kind: "module",
  title: "Market towns",
  minutes: 60,
  reading: {
    passages: [
      passage("The port", [
        {
          type: "multiple_choice",
          instruction: "Choose the correct letter, A, B or C.",
          questions: range(1, 13).map(choice),
        },
      ]),
      passage("The days", [
        {
          type: "true_false_not_given",
          instruction: "Do the statements agree with the passage?",
          questions: range(14, 26).map(fixed),
        },
      ]),
      passage("The goods", [
        {
          type: "sentence_completion",
          wordLimit: 2,
          instruction: "Complete the sentences. Choose NO MORE THAN TWO WORDS from the passage.",
          questions: range(27, 40).map(gap),
        },
      ]),
    ],
  },
};

/** A Reading Express Test of five questions: three choices and two gaps. */
const EXPRESS_TEST = {
  ...MODULE_TEST,
  kind: "express",
  title: "A short market",
  minutes: 5,
  reading: {
    passages: [
      passage("The port", [
        {
          type: "multiple_choice",
          instruction: "Choose the correct letter, A, B or C.",
          questions: range(1, 3).map(choice),
        },
        {
          type: "sentence_completion",
          wordLimit: 2,
          instruction: "Complete the sentences. Choose NO MORE THAN TWO WORDS from the passage.",
          questions: range(4, 5).map(gap),
        },
      ]),
    ],
  },
};

async function addStudent(): Promise<string> {
  const id = randomUUID();
  await database().db.execute(
    sql`INSERT INTO users (id, name, email, role, active, created_at, updated_at)
        VALUES (${id}, 'Someone', ${`${id}@example.com`}, 'student', true, now(), now())`,
  );
  return id;
}

async function publish(json: unknown): Promise<string> {
  const bytes = new TextEncoder().encode(JSON.stringify(json));
  const report = await importTests(database().db, fakeStorage().storage, {
    admin,
    zip: zipFiles([{ name: `t-${randomUUID()}/test.json`, bytes }]),
    sourceName: "t.zip",
    checkVideo: playingVideos,
    at: NOW,
  });
  const testId = report.tests[0]?.testId;
  if (typeof testId !== "string") throw new Error("not imported");
  const result = await publishTest(database().db, { adminId: ADMIN_ID, testId, at: NOW });
  if (!result.ok) throw new Error("not published");
  return testId;
}

async function onTier(
  studentId: string,
  tierRank: 1 | 2,
  trial = false,
  endsAt = at(60 * 24),
): Promise<void> {
  const period = { studentId, tierRank, startsAt: at(-60), endsAt };
  if (trial) await recordTrial(database().db, period);
  else await recordPremiumPeriod(database().db, { ...period, createdBy: ADMIN_ID });
}

/** 1–10 right, 11–13 "A"; 14 FALSE, 15 TRUE, 16–21 right; 27–33 right, 34 too long. */
const MODULE_ANSWERS = [
  ...range(1, 10).map((number) => ({ number, value: "B" })),
  ...range(11, 13).map((number) => ({ number, value: "A" })),
  { number: 14, value: "FALSE" },
  { number: 15, value: "TRUE" },
  ...range(16, 21).map((number) => ({ number, value: "NOT GIVEN" })),
  ...range(27, 33).map((number) => ({ number, value: "Fish" })),
  { number: 34, value: "very fresh sea fish" },
];

async function taken(
  studentId: string,
  testId: string,
  answers: readonly { number: number; value: string }[],
  from = 0,
): Promise<string> {
  const started = await startAttempt(database().db, { studentId, testId, at: at(from) });
  if (!started.ok) throw new Error(`not started: ${started.reason}`);
  const { attemptId } = started;
  await saveAnswers(database().db, { studentId, attemptId, answers, at: at(from + 1) });
  await submitAttempt(database().db, { studentId, attemptId, at: at(from + 4) });
  return attemptId;
}

async function resultOf(studentId: string, attemptId: string): Promise<ReadingResult> {
  const result = await attemptResult(database().db, { studentId, attemptId });
  if (result?.state !== "submitted" || result.module === "writing") throw new Error("no Result");
  return result;
}

/** A Reading Express Test whose one question picks two options: numbers 1 and 2 (ticket 05). */
const CHOOSE_TWO_TEST = {
  ...EXPRESS_TEST,
  title: "Two things the town sold",
  reading: {
    passages: [
      passage("The goods", [
        {
          type: "multiple_choice",
          choose: 2,
          instruction: "Choose TWO letters, A, B or C.",
          questions: [
            {
              ...choice(1),
              options: [...OPTIONS, { id: "D", text: "A river crossing" }],
              answers: ["B", "C"],
            },
          ],
        },
        {
          type: "sentence_completion",
          wordLimit: 2,
          instruction: "Complete the sentences. Choose NO MORE THAN TWO WORDS from the passage.",
          questions: range(3, 5).map(gap),
        },
      ]),
    ],
  },
};

let student: string;
let express: string;
let chooseTwo: string;
let moduleTest: string;

beforeAll(async () => {
  await database().db.execute(
    sql`INSERT INTO users (id, name, email, role, active, created_at, updated_at)
        VALUES (${ADMIN_ID}, 'Admin', 'admin-results@example.com', 'admin', true, now(), now())`,
  );
  express = await publish(EXPRESS_TEST);
  chooseTwo = await publish(CHOOSE_TWO_TEST);
  moduleTest = await publish(MODULE_TEST);
});

beforeEach(async () => {
  student = await addStudent();
  for (const key of ["tiers", "bandTables"] as const)
    await changeSetting(database().db, { key, value: STARTING_SETTINGS[key], admin: ADMIN });
});

const EXPRESS_ANSWERS = [
  { number: 1, value: "B" },
  { number: 2, value: "A" },
  { number: 4, value: "the fresh fish here" },
  { number: 5, value: "fish." },
];

describe("an Express Mock, every Tier (stories 119, 120 and 126)", () => {
  it("shows a score such as 3 of 5, each answer with the correct answer, and no Band Score", async () => {
    const result = await resultOf(student, await taken(student, express, EXPRESS_ANSWERS));
    expect(result).toMatchObject({
      title: "A short market",
      module: "reading",
      kind: "express",
      score: { right: 2, total: 5 },
      band: null,
      byType: null,
      explanations: false,
      locked: { band: false, byType: false, explanations: false },
      secondsTaken: 4 * 60,
      submittedBy: "student",
    });
    expect(result.questions).toEqual([
      expect.objectContaining({
        number: 1,
        prompt: "What was the town in question 1?",
        answer: "B. A market town",
        correctAnswer: "B. A market town",
        right: true,
      }),
      expect.objectContaining({ number: 2, answer: "A. A busy port", right: false }),
      expect.objectContaining({ number: 3, answer: null, right: false }),
      expect.objectContaining({
        number: 4,
        prompt: "Traders sold …… (4).",
        answer: "the fresh fish here",
        correctAnswer: "(fresh) fish",
        right: false,
        reason: { kind: "word_limit", limit: 2 },
      }),
      expect.objectContaining({ number: 5, answer: "fish.", right: true, reason: null }),
    ]);
  });

  it("is the same on every Tier, with nothing locked and no explanation sent", async () => {
    const basic = await resultOf(student, await taken(student, express, EXPRESS_ANSWERS));
    const maxStudent = await addStudent();
    await onTier(maxStudent, 2);
    const max = await resultOf(maxStudent, await taken(maxStudent, express, EXPRESS_ANSWERS));
    const same = (result: ReadingResult) => ({ ...result, attemptId: "", submittedAt: null });
    expect(same(max)).toEqual(same(basic));
    for (const text of ["market town.", "closed long ago", "Fresh fish came"])
      expect(JSON.stringify(max)).not.toContain(text);
  });
});

describe("a choose-two question (ticket 05)", () => {
  it("gives each pick its own row under its own number, with both correct options", async () => {
    const picks = [
      { number: 1, value: "C" },
      { number: 2, value: "A" },
    ];
    const result = await resultOf(student, await taken(student, chooseTwo, picks));
    expect(result.score).toEqual({ right: 1, total: 5 });
    expect(result.questions.slice(0, 2)).toEqual([
      expect.objectContaining({
        number: 1,
        answer: "C. A mountain pass",
        correctAnswer: "B. A market town and C. A mountain pass",
        right: true,
      }),
      expect.objectContaining({ number: 2, answer: "A. A busy port", right: false }),
    ]);
  });
});

describe("a Module Mock on Plus, and on a Plus Trial (stories 121, 122 and 136)", () => {
  it("shows the estimated Band Score from the band table and a breakdown by Question Type", async () => {
    await onTier(student, 1);
    const result = await resultOf(student, await taken(student, moduleTest, MODULE_ANSWERS));
    // 10 + 6 + 7 = 23 correct, band 6.0 in the starting Reading table.
    expect(result).toMatchObject({
      kind: "module",
      trial: false,
      score: { right: 23, total: 40 },
      band: 6,
      explanations: false,
      locked: { band: false, byType: false, explanations: true },
      byType: [
        { type: "multiple_choice", right: 10, total: 13 },
        { type: "true_false_not_given", right: 6, total: 13 },
        { type: "sentence_completion", right: 7, total: 14 },
      ],
    });
    expect(result.questions[33]).toMatchObject({
      number: 34,
      right: false,
      reason: { kind: "word_limit", limit: 2 },
    });
    expect(result.questions[13]).toMatchObject({
      answer: "False",
      correctAnswer: "Not given",
      explanation: null,
      whyWrong: null,
    });
    for (const text of ["market town.", "closed long ago", "never says how often"])
      expect(JSON.stringify(result)).not.toContain(text);
  });

  it("is the same on a Plus Trial, marked as earned on a Trial", async () => {
    await onTier(student, 1, true);
    const result = await resultOf(student, await taken(student, moduleTest, MODULE_ANSWERS));
    expect(result).toMatchObject({
      trial: true,
      band: 6,
      explanations: false,
      locked: { explanations: true },
    });
  });

  it("shows the Band Score and breakdown locked when the Tier's Result did not include them", async () => {
    const tiers = structuredClone(STARTING_SETTINGS.tiers);
    tiers[1].result = { bandScore: false, explanations: false, writingMarking: "none" };
    await changeSetting(database().db, { key: "tiers", value: tiers, admin: ADMIN });
    await onTier(student, 1);
    const result = await resultOf(student, await taken(student, moduleTest, MODULE_ANSWERS));
    expect(result).toMatchObject({
      score: { right: 23, total: 40 },
      band: null,
      byType: null,
      locked: { band: true, byType: true, explanations: true },
    });
  });
});

describe("a Module Mock on Max (stories 123 and 124)", () => {
  it("adds why the correct answer is right with its source, and why a chosen answer is wrong where written", async () => {
    await onTier(student, 2);
    const result = await resultOf(student, await taken(student, moduleTest, MODULE_ANSWERS));
    expect(result).toMatchObject({ band: 6, explanations: true, locked: { explanations: false } });
    expect(result.questions[0]).toMatchObject({
      right: true,
      explanation: { text: "The passage calls it a market town.", source: "B" },
      whyWrong: null,
    });
    expect(result.questions[10]).toMatchObject({
      answer: "A. A busy port",
      right: false,
      explanation: { text: "The passage calls it a market town.", source: "B" },
      whyWrong: "The port is mentioned, but it closed long ago.",
    });
    expect(result.questions[13]).toMatchObject({
      whyWrong: "The passage never says how often it opened.",
    });
    expect(result.questions[15]).toMatchObject({
      right: true,
      explanation: { text: "Days are not mentioned.", source: null },
    });
  });

  it("shows only right or wrong and the correct answer where neither was written", async () => {
    await onTier(student, 2);
    const result = await resultOf(student, await taken(student, moduleTest, MODULE_ANSWERS));
    expect(result.questions[14]).toMatchObject({
      number: 15,
      answer: "True",
      right: false,
      explanation: null,
      whyWrong: null,
    });
    expect(result.questions[39]).toMatchObject({
      number: 40,
      answer: null,
      correctAnswer: "(fresh) fish",
      explanation: null,
      whyWrong: null,
    });
  });
});

describe("a Listening Module Mock (ticket 25)", () => {
  /** Four parts on YouTube, ten Multiple Choice questions each, heard at a time in the recording. */
  const LISTENING_TEST = {
    format: 2,
    module: "listening",
    kind: "module",
    title: "Listening in full",
    listening: {
      recording: { youtube: "video0abcde" },
      parts: [0, 1, 2, 3].map((part) => ({
        from: `${String(part * 9)}:00`,
        to: `${String(part * 9 + 9)}:00`,
        groups: [
          {
            type: "multiple_choice",
            instruction: "Choose the correct letter, A, B or C.",
            questions: range(part * 10 + 1, part * 10 + 10).map((number) => ({
              ...choice(number),
              source: "1:42",
            })),
          },
        ],
      })),
    },
  };

  it("uses the Listening band table, and says where each answer is heard on Max", async () => {
    const testId = await publish(LISTENING_TEST);
    await onTier(student, 2);
    const answers = range(1, 40).map((number) => ({ number, value: number <= 26 ? "B" : "C" }));
    const result = await resultOf(student, await taken(student, testId, answers));
    // 26 correct: 6.5 in the starting Listening table (6.0 in Reading's).
    expect(result).toMatchObject({
      module: "listening",
      score: { right: 26, total: 40 },
      band: 6.5,
      explanations: true,
    });
    expect(result.questions[0]?.explanation).toEqual({
      text: "The passage calls it a market town.",
      source: "1:42",
    });
  });
});

describe("a Result stays as it was earned (story 138)", () => {
  /** No Band Score or explanations on Max any more, and 24 correct needed for 6.0. */
  async function changeTheSettings(): Promise<void> {
    const tiers = structuredClone(STARTING_SETTINGS.tiers);
    tiers[2].result = { bandScore: false, explanations: false, writingMarking: "none" };
    const tables = structuredClone(STARTING_SETTINGS.bandTables);
    tables.reading = tables.reading.map((row) => (row.band === 6 ? { ...row, from: 24 } : row));
    for (const change of [
      { key: "tiers", value: tiers },
      { key: "bandTables", value: tables },
    ] as const)
      expect((await changeSetting(database().db, { ...change, admin: ADMIN })).ok).toBe(true);
  }

  /** A new version of the Test: another title, and A the answer to questions 1 to 13. */
  async function changeTheTest(testId: string): Promise<void> {
    const [first, ...rest] = MODULE_TEST.reading.passages;
    const group = {
      ...first?.groups[0],
      questions: range(1, 13).map((n) => ({ ...choice(n), answers: ["A"] })),
    };
    const content = {
      ...MODULE_TEST,
      title: "Renamed",
      reading: { passages: [{ ...first, groups: [group] }, ...rest] },
    };
    const saved = await saveTestContent(database().db, {
      adminId: ADMIN_ID,
      testId,
      at: at(20),
      content,
    });
    expect(saved.ok).toBe(true);
  }

  it("is unchanged after the Student's Tier, the Settings and the Test change", async () => {
    const testId = await publish(MODULE_TEST);
    // Max until just after submitting, then Basic.
    await onTier(student, 2, false, at(5));
    const attemptId = await taken(student, testId, MODULE_ANSWERS);
    const before = await resultOf(student, attemptId);
    await changeTheSettings();
    await changeTheTest(testId);
    expect(await resultOf(student, attemptId)).toEqual(before);
    expect(before).toMatchObject({ title: "Market towns", band: 6, explanations: true });
  });
});

describe("a Premium Period that ends during a Module Mock (ticket 39; stories 58 and 59)", () => {
  const job = (when: Date) =>
    premiumEndingsJob({
      db: database().db,
      now: () => when,
      tierNames: () => Promise.resolve(["Basic", "Plus", "Max"] as const),
      studentEmail: () => Promise.resolve(null),
      sendMail: () => Promise.resolve(),
    });
  const envelope = { correlationId: randomUUID(), data: {} };

  it("finishes with the Result the entitlement copy promised, then the Student is on Basic", async () => {
    // Max until two minutes after the start; the ending job runs before the submit.
    await onTier(student, 2, false, at(2));
    const started = await startAttempt(database().db, {
      studentId: student,
      testId: moduleTest,
      at: at(0),
    });
    if (!started.ok) throw new Error("not started");
    const { attemptId } = started;
    await saveAnswers(database().db, {
      studentId: student,
      attemptId,
      answers: MODULE_ANSWERS,
      at: at(1),
    });
    await job(at(3)).handle(envelope, memoryLogger().logger);
    await submitAttempt(database().db, { studentId: student, attemptId, at: at(4) });
    const result = await resultOf(student, attemptId);
    expect(result).toMatchObject({ band: 6, explanations: true, locked: { explanations: false } });
    expect(result.questions[0]).toMatchObject({
      explanation: { text: "The passage calls it a market town.", source: "B" },
    });
    expect(await tierAt(database().db, student, at(5))).toEqual({
      rank: 0,
      trial: false,
      endsAt: null,
    });
    const again = await startAttempt(database().db, {
      studentId: student,
      testId: moduleTest,
      at: at(6),
    });
    expect(again.ok).toBe(false);
  });

  it("leaves every past Result exactly as it was after the end and the ending job", async () => {
    await onTier(student, 1, false, at(10));
    const earned = await taken(student, moduleTest, MODULE_ANSWERS);
    const before = await resultOf(student, earned);
    await job(at(11)).handle(envelope, memoryLogger().logger);
    expect(await resultOf(student, earned)).toEqual(before);
    expect(before).toMatchObject({ band: 6, explanations: false });
  });
});

describe("whose Result it is", () => {
  it("is the Student's own only; one still running says so", async () => {
    const started = await startAttempt(database().db, {
      studentId: student,
      testId: express,
      at: NOW,
    });
    if (!started.ok) throw new Error("not started");
    const { attemptId } = started;
    expect(await attemptResult(database().db, { studentId: student, attemptId })).toEqual({
      state: "running",
      attemptId,
    });
    await submitAttempt(database().db, { studentId: student, attemptId, at: at(1) });
    const other = await addStudent();
    expect(await attemptResult(database().db, { studentId: other, attemptId })).toBeNull();
    for (const unknown of [randomUUID(), "nonsense"])
      expect(
        await attemptResult(database().db, { studentId: student, attemptId: unknown }),
      ).toBeNull();
  });
});

describe("the Tests page's Taken badges, from the Student's own Results (ticket 24)", () => {
  it("counts each Test taken, with the last score and the best, as the Result shows them", async () => {
    await taken(student, express, EXPRESS_ANSWERS);
    await taken(student, express, [{ number: 1, value: "B" }], 10);
    expect(Object.fromEntries(await takenTests(database().db, student))).toEqual({
      [express]: {
        times: 2,
        last: { right: 1, total: 5, band: null },
        best: { right: 2, total: 5, band: null },
      },
    });
  });

  it("shows the estimated Band Score where the Result has one", async () => {
    await onTier(student, 1);
    const result = await resultOf(student, await taken(student, moduleTest, MODULE_ANSWERS));
    expect(result.band).not.toBeNull();
    expect((await takenTests(database().db, student)).get(moduleTest)).toEqual({
      times: 1,
      last: { ...result.score, band: result.band },
      best: null,
    });
  });

  it("is never changed by another Student's Results, nor by an Attempt still running", async () => {
    const other = await addStudent();
    await taken(other, express, EXPRESS_ANSWERS);
    expect((await takenTests(database().db, student)).size).toBe(0);
    await startAttempt(database().db, { studentId: student, testId: express, at: NOW });
    expect((await takenTests(database().db, student)).size).toBe(0);
  });
});

describe("the latest Reading and Listening bands, for Writing's out-of-line check (ticket 32)", () => {
  it("is the band of the newest Module Mock with one; none for a Module not taken", async () => {
    await onTier(student, 1);
    expect(await latestModuleBands(database().db, student)).toEqual({
      reading: null,
      listening: null,
    });
    await taken(student, express, EXPRESS_ANSWERS);
    expect((await latestModuleBands(database().db, student)).reading).toBeNull();
    const first = await resultOf(student, await taken(student, moduleTest, MODULE_ANSWERS, 10));
    const newest = await resultOf(student, await taken(student, moduleTest, [], 20));
    expect(first.band).not.toEqual(newest.band);
    expect(await latestModuleBands(database().db, student)).toEqual({
      reading: newest.band,
      listening: null,
    });
  });

  it("never reads another Student's Results", async () => {
    const other = await addStudent();
    await onTier(other, 1);
    await taken(other, moduleTest, MODULE_ANSWERS);
    expect(await latestModuleBands(database().db, student)).toEqual({
      reading: null,
      listening: null,
    });
  });
});
