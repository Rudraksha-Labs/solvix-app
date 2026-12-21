import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";

import { zipFiles } from "@/lib/zip";
import type { AccountUser } from "@/modules/accounts";
import { monthlyAllowance } from "@/modules/entitlements";
import { importTests, publishTest } from "@/modules/question-bank";
import { captured } from "@tests/support/captured-logger";
import { freshTestDatabase } from "@tests/support/database";
import { fakeStorage } from "@tests/support/fake-storage";
import { AUDIO } from "@tests/support/file-fixtures";
import { HOSTILE_STRINGS } from "@tests/support/hostile-input";

import { startTest } from "../../../(student)/tests/[testId]/actions";
import {
  cancelMyAttempt,
  holdMyRecording,
  releaseMyRecording,
  reportMyRecording,
  startMyRecording,
} from "./actions";
import { playingVideos } from "@tests/support/videos";

// Ticket 25 (stories 98, 103, 104 and 108): starting the recording, reporting its place and
// cancelling a test whose recording cannot be played, from the Student's page. Only a Student, on
// their own Attempt; a visitor, an Admin and another Student get "not found"; another origin is
// refused; input is checked on the server; the log has ids and outcomes.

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

const TEST = {
  format: 2,
  module: "listening",
  kind: "express",
  title: "Joining the library",
  listening: {
    recording: { audio: "library.mp3" },
    parts: [
      {
        from: "0:00",
        to: "4:00",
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

async function aUser(role: AccountUser["role"]): Promise<AccountUser> {
  const email = `${randomUUID()}@example.com`;
  const { rows } = await database().db.execute<{ id: string }>(
    sql`INSERT INTO users (name, email, role, email_confirmed, created_at, updated_at)
        VALUES ('Asha', ${email}, ${role}, true, now(), now()) RETURNING id`,
  );
  return { id: rows[0]?.id ?? "", name: "Asha", email, role, confirmed: true };
}

async function publishedTest(): Promise<string> {
  const admin = await aUser("admin");
  const report = await importTests(database().db, fakeStorage().storage, {
    admin: { userId: admin.id, role: "admin" },
    zip: zipFiles([
      { name: "library/test.json", bytes: new TextEncoder().encode(JSON.stringify(TEST)) },
      { name: "library/library.mp3", bytes: AUDIO.mp3 },
    ]),
    sourceName: "library.zip",
    checkVideo: playingVideos,
    at: new Date(),
  });
  const testId = report.tests[0]?.testId ?? "";
  const published = await publishTest(database().db, { adminId: admin.id, testId, at: new Date() });
  if (!published.ok) throw new Error(JSON.stringify([report, published]));
  return testId;
}

async function startedAs(user: AccountUser): Promise<string> {
  request.user = user;
  const result = await startTest({ testId: await publishedTest() });
  if (!result.ok || !result.data.ok) throw new Error("not started");
  return result.data.attemptId;
}

async function expressLeft(user: AccountUser): Promise<number | undefined> {
  const allowance = await monthlyAllowance(database().db, user.id, new Date());
  return allowance.kinds.find((line) => line.kind === "express")?.left;
}

let student: AccountUser;

beforeEach(async () => {
  await database().db.execute(sql`truncate attempts, allowance_uses, tests, users cascade`);
  request.headers = new Headers({ origin: ORIGIN });
  student = await aUser("student");
  request.user = student;
});

describe("a Student's Listening test", () => {
  it("starts the timer with the recording and keeps the place reported", async () => {
    const attemptId = await startedAs(student);
    const before = Date.now();
    const started = await startMyRecording({ attemptId });
    const clock = started.ok && started.data.ok ? started.data : null;
    expect((clock?.deadline ?? 0) - (clock?.now ?? 0)).toBe(4.5 * 60 * 1000);
    expect(clock?.now).toBeGreaterThanOrEqual(before);
    const reported = await reportMyRecording({ attemptId, part: 0, seconds: 0.5, ended: false });
    expect(reported).toMatchObject({ ok: true, data: { ok: true, place: { part: 0 } } });
  });

  it("brings the deadline forward to the checking time when the last part ends", async () => {
    const attemptId = await startedAs(student);
    await startMyRecording({ attemptId });
    const reported = await reportMyRecording({ attemptId, part: 0, seconds: 0, ended: true });
    const data = reported.ok && reported.data.ok ? reported.data : null;
    expect((data?.deadline ?? 0) - (data?.now ?? 0)).toBeLessThanOrEqual(60 * 1000);
  });

  it("cancels a test whose recording never started, giving the allowance back", async () => {
    const attemptId = await startedAs(student);
    expect(await expressLeft(student)).toBe(7);
    expect(await cancelMyAttempt({ attemptId })).toEqual({ ok: true, data: { ok: true } });
    expect(await expressLeft(student)).toBe(8);
  });

  it("holds a part the browser would not start, and lets it go at the press (decision 246)", async () => {
    const attemptId = await startedAs(student);
    const deadlineOf = (result: Awaited<ReturnType<typeof holdMyRecording>>) =>
      result.ok && result.data.ok ? result.data.deadline : 0;
    const before = deadlineOf(await startMyRecording({ attemptId }));
    expect(deadlineOf(await holdMyRecording({ attemptId, part: 0 }))).toBe(before + 60 * 1000);
    expect(await holdMyRecording({ attemptId, part: 0 })).toEqual({
      ok: true,
      data: { ok: false, reason: "not_due" },
    });
    const released = deadlineOf(await releaseMyRecording({ attemptId }));
    expect(released).toBeGreaterThanOrEqual(before);
    expect(released).toBeLessThan(before + 60 * 1000);
  });

  it("logs ids and outcomes with a correlation id", async () => {
    const attemptId = await startedAs(student);
    await startMyRecording({ attemptId });
    await holdMyRecording({ attemptId, part: 0 });
    await releaseMyRecording({ attemptId });
    await cancelMyAttempt({ attemptId });
    const log = captured.text();
    for (const line of [
      "recording started",
      "recording held",
      "recording released",
      "attempt cancelled",
      "correlation_id",
      attemptId,
    ])
      expect(log).toContain(line);
  });
});

describe("who may use them", () => {
  it("answers not found to a visitor, an Admin and another Student, changing nothing", async () => {
    const attemptId = await startedAs(student);
    for (const someone of [null, await aUser("admin"), await aUser("student")]) {
      request.user = someone;
      expect(await startMyRecording({ attemptId })).toEqual(NOT_FOUND);
      expect(await reportMyRecording({ attemptId, part: 0, seconds: 1, ended: false })).toEqual(
        NOT_FOUND,
      );
      expect(await cancelMyAttempt({ attemptId })).toEqual(NOT_FOUND);
      expect(await holdMyRecording({ attemptId, part: 0 })).toEqual(NOT_FOUND);
      expect(await releaseMyRecording({ attemptId })).toEqual(NOT_FOUND);
    }
    expect(await expressLeft(student)).toBe(7);
  });

  it("refuses every change from another origin", async () => {
    const attemptId = await startedAs(student);
    request.headers = new Headers({ origin: "https://evil.example" });
    expect(await startMyRecording({ attemptId })).toMatchObject({ ok: false });
    expect(await reportMyRecording({ attemptId, part: 0, seconds: 1, ended: false })).toMatchObject(
      { ok: false },
    );
    expect(await cancelMyAttempt({ attemptId })).toMatchObject({ ok: false });
    expect(await holdMyRecording({ attemptId, part: 0 })).toMatchObject({ ok: false });
    expect(await releaseMyRecording({ attemptId })).toMatchObject({ ok: false });
    expect(await expressLeft(student)).toBe(7);
  });
});

describe("refused input", () => {
  const places: readonly (readonly [string, Record<string, unknown>])[] = [
    ["a missing part", { seconds: 1, ended: false }],
    ["a missing ended", { part: 0, seconds: 1 }],
    ["an unknown field", { part: 0, seconds: 1, ended: false, deadline: 0 }],
    ["a part as text", { part: "0", seconds: 1, ended: false }],
    ["a negative part", { part: -1, seconds: 1, ended: false }],
    ["a fractional part", { part: 0.5, seconds: 1, ended: false }],
    ["a part beyond any Test", { part: 10, seconds: 1, ended: false }],
    ["negative seconds", { part: 0, seconds: -1, ended: false }],
    ["seconds beyond any recording", { part: 0, seconds: 4 * 3600 + 1, ended: false }],
    ["seconds as text", { part: 0, seconds: "12", ended: false }],
    ["ended as text", { part: 0, seconds: 1, ended: "true" }],
    ...HOSTILE_STRINGS.map(
      (text) => [`the seconds ${text}`, { part: 0, seconds: text, ended: false }] as const,
    ),
  ];

  it.each(places)("refuses a place with %s", async (_case, input) => {
    const attemptId = await startedAs(student);
    await startMyRecording({ attemptId });
    expect(await reportMyRecording({ attemptId, ...input })).toMatchObject({ ok: false });
  });

  it("answers that the recording has not started, and that a part is unknown", async () => {
    const attemptId = await startedAs(student);
    expect(await reportMyRecording({ attemptId, part: 0, seconds: 1, ended: false })).toEqual({
      ok: true,
      data: { ok: false, reason: "not_started" },
    });
    await startMyRecording({ attemptId });
    expect(await reportMyRecording({ attemptId, part: 3, seconds: 1, ended: false })).toEqual({
      ok: true,
      data: { ok: false, reason: "unknown_part" },
    });
  });

  const ids: readonly (readonly [string, unknown])[] = [
    ["a missing id", {}],
    ["an id that is a number", { attemptId: 7 }],
    ["an unknown field", { attemptId: randomUUID(), why: "broken" }],
    ...HOSTILE_STRINGS.map((text) => [`the id ${text}`, { attemptId: text }] as const),
  ];

  it.each(ids)("refuses a start, a release or a cancel with %s", async (_case, input) => {
    expect(await startMyRecording(input)).toMatchObject({ ok: false });
    expect(await releaseMyRecording(input)).toMatchObject({ ok: false });
    expect(await cancelMyAttempt(input)).toMatchObject({ ok: false });
  });

  const holds: readonly (readonly [string, Record<string, unknown>])[] = [
    ["a missing part", {}],
    ["a part as text", { part: "0" }],
    ["a negative part", { part: -1 }],
    ["a fractional part", { part: 0.5 }],
    ["a part beyond any Test", { part: 10 }],
    ["an unknown field", { part: 0, seconds: 3 }],
    ...HOSTILE_STRINGS.map((text) => [`the part ${text}`, { part: text }] as const),
  ];

  it.each(holds)("refuses a hold with %s", async (_case, input) => {
    const attemptId = await startedAs(student);
    await startMyRecording({ attemptId });
    expect(await holdMyRecording({ attemptId, ...input })).toMatchObject({ ok: false });
  });
});
