import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";

import { freshTestDatabase } from "@tests/support/database";
import { fakeStorage } from "@tests/support/fake-storage";
import { playingVideos } from "@tests/support/videos";
import { zipFiles } from "@/lib/zip";
import { startAttempt } from "@/modules/attempts";
import { importTests, publishTest } from "@/modules/question-bank";

import { ticketContextOf } from "./support";

// Ticket 41 (story 167; spec, Support): what a report's context may name is checked on the
// server against the real Attempts and Question Bank. The Student's own Attempt gives its Test,
// version and a question the Test has; another Student's Attempt, an unknown one, a question the
// Test does not have and a Test that is not published are dropped.

const database = freshTestDatabase();
const NOW = new Date("2026-12-10T06:00:00Z");
const ADMIN_ID = randomUUID();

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
        paragraphs: [{ letter: "A", text: "Night markets open after dark in many towns." }],
        groups: [
          {
            type: "multiple_choice",
            instruction: "Choose the correct letter, A, B or C.",
            questions: [1, 2, 3].map((number) => ({
              number,
              prompt: `Question ${String(number)} about the markets?`,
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
} as const;

async function addUser(role: "student" | "admin", id: string = randomUUID()): Promise<string> {
  await database().db.execute(
    sql`INSERT INTO users (id, name, email, role, active, created_at, updated_at)
        VALUES (${id}, 'Someone', ${`${randomUUID()}@example.com`}, ${role}, true, now(), now())`,
  );
  return id;
}

async function imported(): Promise<string> {
  const report = await importTests(database().db, fakeStorage().storage, {
    admin: { userId: ADMIN_ID, role: "admin" },
    zip: zipFiles([{ name: "t/test.json", bytes: new TextEncoder().encode(JSON.stringify(TEST)) }]),
    sourceName: "t.zip",
    checkVideo: playingVideos,
    at: NOW,
  });
  const testId = report.tests[0]?.testId;
  if (typeof testId !== "string") throw new Error("not imported");
  return testId;
}

async function published(): Promise<string> {
  const testId = await imported();
  const result = await publishTest(database().db, { adminId: ADMIN_ID, testId, at: NOW });
  if (!result.ok) throw new Error("not published");
  return testId;
}

async function attemptOf(studentId: string, testId: string): Promise<string> {
  const result = await startAttempt(database().db, { studentId, testId, at: NOW });
  if (!result.ok) throw new Error(`not started: ${result.reason}`);
  return result.attemptId;
}

beforeAll(async () => {
  await addUser("admin", ADMIN_ID);
});

describe("what a report's context may name (story 167)", () => {
  it("keeps the Test, its version and a question it has, from the Student's own Attempt", async () => {
    const sita = await addUser("student");
    const testId = await published();
    const attemptId = await attemptOf(sita, testId);
    const kept = await ticketContextOf(database().db, sita, { attemptId, question: 3 });
    expect(kept).toMatchObject({ testId, testTitle: "Night markets", question: 3 });
    expect(kept?.testVersionId).toMatch(/^[0-9a-f-]{36}$/);
    const beyond = await ticketContextOf(database().db, sita, { attemptId, question: 4 });
    expect(beyond).toMatchObject({ testId, question: null });
  });

  it("drops another Student's Attempt and an unknown one", async () => {
    const sita = await addUser("student");
    const ram = await addUser("student");
    const attemptId = await attemptOf(sita, await published());
    expect(await ticketContextOf(database().db, ram, { attemptId, question: 1 })).toBeNull();
    const unknown = { attemptId: randomUUID(), question: 1 };
    expect(await ticketContextOf(database().db, sita, unknown)).toBeNull();
  });

  it("keeps a published Test without a version or question, and drops a Draft or unknown one", async () => {
    const sita = await addUser("student");
    const testId = await published();
    expect(await ticketContextOf(database().db, sita, { testId, question: 2 })).toEqual({
      testId,
      testVersionId: null,
      testTitle: "Night markets",
      question: null,
    });
    const draft = await imported();
    expect(await ticketContextOf(database().db, sita, { testId: draft })).toBeNull();
    expect(await ticketContextOf(database().db, sita, { testId: randomUUID() })).toBeNull();
    expect(await ticketContextOf(database().db, sita, {})).toBeNull();
  });
});
