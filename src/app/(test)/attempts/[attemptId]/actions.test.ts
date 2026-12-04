import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";

import { zipFiles } from "@/lib/zip";
import type { AccountUser } from "@/modules/accounts";
import { openAttempt } from "@/modules/attempts";
import { importTests, publishTest } from "@/modules/question-bank";
import { captured } from "@tests/support/captured-logger";
import { freshTestDatabase } from "@tests/support/database";
import { fakeStorage } from "@tests/support/fake-storage";
import { HOSTILE_STRINGS } from "@tests/support/hostile-input";

import { startTest } from "../../../(student)/tests/[testId]/actions";
import { saveMyAnswers, submitMyAttempt } from "./actions";
import { playingVideos } from "@tests/support/videos";

// Ticket 19 (stories 6, 71, 74, 75, 79 and 80): starting, saving and submitting from the
// Student's pages. Only a Student, on their own Attempt; a visitor, an Admin and another Student
// get "not found"; another origin is refused; input is checked on the server; an unconfirmed
// Student is asked to confirm first; the log has ids and outcomes, never an answer.

vi.mock("@/lib/logger/shared", () => import("@tests/support/captured-logger"));
const request = vi.hoisted((): { headers: Headers; user: AccountUser | null } => ({
  headers: new Headers(),
  user: null,
}));
vi.mock("next/headers", () => ({ headers: () => Promise.resolve(request.headers) }));
vi.mock("../../../_server/accounts", () => ({
  currentUser: () => Promise.resolve(request.user),
}));
const database = freshTestDatabase();
vi.mock("@/lib/db", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/db")>();
  return { ...real, getDatabase: () => database().db };
});

const ORIGIN = "http://localhost:3000";
const NOT_FOUND = { ok: true, data: { ok: false, reason: "not_found" } };
const SECRET_ANSWER = "My-own-secret-answer-text";

const TEST = {
  format: 2,
  module: "reading",
  kind: "express",
  title: "Night markets",
  minutes: 5,
  reading: {
    passages: [
      {
        title: "After dark",
        paragraphs: [{ letter: "A", text: "Night markets open after dark." }],
        groups: [
          {
            type: "multiple_choice",
            instruction: "Choose the correct letter, A, B or C.",
            questions: [1, 2].map((number) => ({
              number,
              prompt: `Question ${String(number)}?`,
              options: [
                { id: "A", text: "One" },
                { id: "B", text: "Two" },
                { id: "C", text: "Three" },
              ],
              answers: ["B"],
            })),
          },
        ],
      },
    ],
  },
};

async function aUser(role: AccountUser["role"], confirmed = true): Promise<AccountUser> {
  const email = `${randomUUID()}@example.com`;
  const { rows } = await database().db.execute<{ id: string }>(
    sql`INSERT INTO users (name, email, role, email_confirmed, created_at, updated_at)
        VALUES ('Asha', ${email}, ${role}, ${confirmed}, now(), now()) RETURNING id`,
  );
  return { id: rows[0]?.id ?? "", name: "Asha", email, role, confirmed };
}

async function publishedTest(): Promise<string> {
  const admin = await aUser("admin");
  const bytes = new TextEncoder().encode(JSON.stringify(TEST));
  const report = await importTests(database().db, fakeStorage().storage, {
    admin: { userId: admin.id, role: "admin" },
    zip: zipFiles([{ name: "markets/test.json", bytes }]),
    sourceName: "markets.zip",
    checkVideo: playingVideos,
    at: new Date(),
  });
  const testId = report.tests[0]?.testId ?? "";
  await publishTest(database().db, { adminId: admin.id, testId, at: new Date() });
  return testId;
}

async function startedAs(user: AccountUser): Promise<string> {
  request.user = user;
  const result = await startTest({ testId: await publishedTest() });
  if (!result.ok || !result.data.ok) throw new Error("not started");
  return result.data.attemptId;
}

async function answersOf(user: AccountUser, attemptId: string) {
  const opened = await openAttempt(database().db, {
    studentId: user.id,
    attemptId,
    at: new Date(),
  });
  return opened?.state === "running" ? opened.answers : null;
}

let student: AccountUser;

beforeEach(async () => {
  await database().db.execute(sql`truncate attempts, allowance_uses, tests, users cascade`);
  request.headers = new Headers({ origin: ORIGIN });
  student = await aUser("student");
  request.user = student;
});

describe("a Student taking a test", () => {
  it("starts, saves, and submits once; a second submit changes nothing", async () => {
    const attemptId = await startedAs(student);
    const saved = await saveMyAnswers({ attemptId, answers: [{ number: 1, value: "B" }] });
    expect(saved).toMatchObject({ ok: true, data: { ok: true } });
    expect(await answersOf(student, attemptId)).toEqual({ 1: "B" });
    expect(await submitMyAttempt({ attemptId })).toEqual({
      ok: true,
      data: { ok: true, attemptId },
    });
    expect(await submitMyAttempt({ attemptId })).toEqual({
      ok: true,
      data: { ok: true, attemptId },
    });
    expect(await saveMyAnswers({ attemptId, answers: [{ number: 2, value: "A" }] })).toEqual({
      ok: true,
      data: { ok: false, reason: "closed" },
    });
  });

  it("is answered the deadline and the server's time with each save (ADR 0004)", async () => {
    const attemptId = await startedAs(student);
    const before = Date.now();
    const saved = await saveMyAnswers({ attemptId, answers: [{ number: 1, value: "A" }] });
    const data = saved.ok && saved.data.ok ? saved.data : null;
    expect(data?.now).toBeGreaterThanOrEqual(before);
    expect((data?.deadline ?? 0) - before).toBeLessThanOrEqual(5 * 60 * 1000);
  });

  it("is sent to the Attempt in progress instead of starting a second", async () => {
    const attemptId = await startedAs(student);
    expect(await startTest({ testId: await publishedTest() })).toEqual({
      ok: true,
      data: { ok: false, reason: "in_progress", attemptId },
    });
  });

  it("asks an unconfirmed Student to confirm their email first, starting nothing", async () => {
    request.user = await aUser("student", false);
    expect(await startTest({ testId: await publishedTest() })).toEqual({
      ok: true,
      data: { ok: false, reason: "confirm-email" },
    });
    const { rows } = await database().db.execute(sql`select id from attempts`);
    expect(rows).toHaveLength(0);
  });

  it("logs ids and outcomes with a correlation id, never an answer", async () => {
    const attemptId = await startedAs(student);
    await saveMyAnswers({ attemptId, answers: [{ number: 1, value: SECRET_ANSWER }] });
    await submitMyAttempt({ attemptId });
    const log = captured.text();
    for (const line of ["test start", "answers saved", "attempt submitted", "correlation_id"])
      expect(log).toContain(line);
    expect(log).toContain(attemptId);
    expect(log).not.toContain(SECRET_ANSWER);
  });
});

describe("who may use them", () => {
  it("answers not found to a visitor and an Admin, starting and changing nothing", async () => {
    const attemptId = await startedAs(student);
    const testId = await publishedTest();
    for (const someone of [null, await aUser("admin")]) {
      request.user = someone;
      expect(await startTest({ testId })).toEqual(NOT_FOUND);
      expect(await saveMyAnswers({ attemptId, answers: [{ number: 1, value: "C" }] })).toEqual(
        NOT_FOUND,
      );
      expect(await submitMyAttempt({ attemptId })).toEqual(NOT_FOUND);
    }
    expect(await answersOf(student, attemptId)).toEqual({});
  });

  it("answers not found for another Student's Attempt", async () => {
    const attemptId = await startedAs(student);
    request.user = await aUser("student");
    expect(await saveMyAnswers({ attemptId, answers: [{ number: 1, value: "C" }] })).toEqual(
      NOT_FOUND,
    );
    expect(await submitMyAttempt({ attemptId })).toEqual(NOT_FOUND);
    expect(await answersOf(student, attemptId)).toEqual({});
  });

  it("refuses every change from another origin", async () => {
    const attemptId = await startedAs(student);
    const testId = await publishedTest();
    request.headers = new Headers({ origin: "https://evil.example" });
    expect(await startTest({ testId })).toMatchObject({ ok: false });
    expect(await saveMyAnswers({ attemptId, answers: [{ number: 1, value: "C" }] })).toMatchObject({
      ok: false,
    });
    expect(await submitMyAttempt({ attemptId })).toMatchObject({ ok: false });
    expect(await answersOf(student, attemptId)).toEqual({});
  });
});

describe("refused input", () => {
  const saves: readonly (readonly [string, Record<string, unknown>])[] = [
    ["no answers", { answers: [] }],
    ["a missing list", {}],
    ["an unknown field", { answers: [{ number: 1, value: "A" }], deadline: 0 }],
    ["an unknown field in an answer", { answers: [{ number: 1, value: "A", right: true }] }],
    ["a number as text", { answers: [{ number: "1", value: "A" }] }],
    ["a question number of 0", { answers: [{ number: 0, value: "A" }] }],
    ["a fractional number", { answers: [{ number: 1.5, value: "A" }] }],
    ["an over-long answer", { answers: [{ number: 1, value: "A".repeat(201) }] }],
    ["a control character", { answers: [{ number: 1, value: "A\u0000" }] }],
    ["the same question twice", { answers: [1, 1].map((number) => ({ number, value: "A" })) }],
    [
      "too many answers",
      { answers: Array.from({ length: 101 }, (_, i) => ({ number: i + 1, value: "A" })) },
    ],
    ["a question the Test does not have", { answers: [{ number: 3, value: "A" }] }],
  ];

  it.each(saves)("refuses a save with %s, saving nothing", async (_case, input) => {
    const attemptId = await startedAs(student);
    const result = await saveMyAnswers({ attemptId, ...input });
    expect(result.ok && result.data.ok).toBe(false);
    expect(await answersOf(student, attemptId)).toEqual({});
  });

  it.each(HOSTILE_STRINGS)("keeps the answer %s as plain text", async (text) => {
    const attemptId = await startedAs(student);
    const value = text.slice(0, 200);
    await saveMyAnswers({ attemptId, answers: [{ number: 1, value }] });
    expect(await answersOf(student, attemptId)).toEqual({ 1: value });
  });

  const ids: readonly (readonly [string, unknown])[] = [
    ["a missing id", {}],
    ["an id that is a number", { testId: 7 }],
    ["an over-long id", { testId: "a".repeat(5000) }],
    ["an unknown field", { testId: randomUUID(), at: "2020-01-01" }],
    ...HOSTILE_STRINGS.map((text) => [`the id ${text}`, { testId: text }] as const),
  ];

  it.each(ids)("refuses a start with %s, starting nothing", async (_case, input) => {
    expect(await startTest(input)).toMatchObject({ ok: false });
    const { rows } = await database().db.execute(sql`select id from attempts`);
    expect(rows).toHaveLength(0);
  });

  it("answers not found for a Test a Student cannot start, and an unknown Attempt", async () => {
    expect(await startTest({ testId: randomUUID() })).toEqual(NOT_FOUND);
    expect(await submitMyAttempt({ attemptId: randomUUID() })).toEqual(NOT_FOUND);
    expect(await submitMyAttempt({ attemptId: "not-an-id" })).toMatchObject({ ok: false });
  });
});
