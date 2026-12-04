import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";

import { WRITING_MAX } from "@/lib/forms/attempts";
import { startQueue, type Queue } from "@/lib/jobs";
import { zipFiles } from "@/lib/zip";
import type { AccountUser } from "@/modules/accounts";
import { openAttempt } from "@/modules/attempts";
import { attemptMarking, MARK_WRITING } from "@/modules/marking";
import { recordPremiumPeriod } from "@/modules/premium";
import { fileStorage } from "@/modules/files";
import { importTests, publishTest } from "@/modules/question-bank";
import { captured } from "@tests/support/captured-logger";
import { freshTestDatabase } from "@tests/support/database";
import { fakeStorage } from "@tests/support/fake-storage";
import { formatFolders } from "@tests/support/format-checker";
import { HOSTILE_STRINGS } from "@tests/support/hostile-input";
import { playingVideos } from "@tests/support/videos";

import { startTest } from "../../../(student)/tests/[testId]/actions";
import { saveMyWriting, submitMyAttempt } from "./actions";

// Ticket 27 (stories 115 and 116): saving a Writing Attempt's text from the test screen. Only a
// Student, on their own Attempt; a visitor, an Admin and another Student get "not found";
// another origin is refused; the text is checked on the server (its task, its length, no control
// characters but line breaks) and kept as plain text; the log has ids and counts, never the text.

vi.mock("@/lib/logger/shared", () => import("@tests/support/captured-logger"));
const request = vi.hoisted((): { headers: Headers; user: AccountUser | null } => ({
  headers: new Headers(),
  user: null,
}));
vi.mock("next/headers", () => ({ headers: () => Promise.resolve(request.headers) }));
const queued = vi.hoisted((): { queue: Promise<Queue> | null } => ({ queue: null }));
vi.mock("../../../_server/accounts", () => ({
  currentUser: () => Promise.resolve(request.user),
  appQueue: () => {
    queued.queue ??= startQueue({ databaseUrl: database().url, logger: captured.logger });
    return queued.queue;
  },
}));
const database = freshTestDatabase();
vi.mock("@/lib/db", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/db")>();
  return { ...real, getDatabase: () => database().db };
});
const store = fakeStorage();
vi.mock("@/modules/files", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/modules/files")>();
  return { ...real, fileStorage: () => store.storage };
});

const ORIGIN = "http://localhost:3000";
const NOT_FOUND = { ok: true, data: { ok: false, reason: "not_found" } };
const SECRET_TEXT = "My-own-secret-essay-sentence";

async function aUser(role: AccountUser["role"]): Promise<AccountUser> {
  const email = `${randomUUID()}@example.com`;
  const { rows } = await database().db.execute<{ id: string }>(
    sql`INSERT INTO users (name, email, role, email_confirmed, created_at, updated_at)
        VALUES ('Asha', ${email}, ${role}, true, now(), now()) RETURNING id`,
  );
  return { id: rows[0]?.id ?? "", name: "Asha", email, role, confirmed: true };
}

async function publishedExample(name: string): Promise<string> {
  const folder = formatFolders("examples").find((item) => item.name === name);
  if (folder === undefined) throw new Error(`no example ${name}`);
  const admin = await aUser("admin");
  const report = await importTests(database().db, store.storage, {
    admin: { userId: admin.id, role: "admin" },
    zip: zipFiles(
      Object.entries(folder.files).map(([file, bytes]) => ({ name: `w/${file}`, bytes })),
    ),
    sourceName: "writing.zip",
    checkVideo: playingVideos,
    at: new Date(),
  });
  const testId = report.tests[0]?.testId ?? "";
  await publishTest(database().db, { adminId: admin.id, testId, at: new Date() });
  return testId;
}

async function startedAs(user: AccountUser, example = "writing-express-two-rivers") {
  request.user = user;
  const result = await startTest({ testId: await publishedExample(example) });
  if (!result.ok || !result.data.ok) throw new Error("not started");
  return result.data.attemptId;
}

async function textsOf(user: AccountUser, attemptId: string) {
  const opened = await openAttempt(
    database().db,
    { studentId: user.id, attemptId, at: new Date() },
    fileStorage(),
  );
  return opened?.state === "running" ? opened.answers : null;
}

let student: AccountUser;

beforeEach(async () => {
  await database().db.execute(sql`truncate attempts, allowance_uses, tests, users cascade`);
  request.headers = new Headers({ origin: ORIGIN });
  student = await aUser("student");
  request.user = student;
});

describe("a Student writing", () => {
  it("saves the task's whole text with its line breaks, and is told the clock", async () => {
    const attemptId = await startedAs(student);
    const text = "First paragraph.\n\nSecond paragraph.";
    const before = Date.now();
    const saved = await saveMyWriting({ attemptId, answers: [{ number: 1, value: text }] });
    const data = saved.ok && saved.data.ok ? saved.data : null;
    expect(data?.now).toBeGreaterThanOrEqual(before);
    expect((data?.deadline ?? 0) - before).toBeLessThanOrEqual(10 * 60 * 1000);
    expect(await textsOf(student, attemptId)).toEqual({ 1: text });
  });

  it("saves a text as long as the longest kept", async () => {
    const attemptId = await startedAs(student);
    const value = "w ".repeat(WRITING_MAX / 2);
    const saved = await saveMyWriting({ attemptId, answers: [{ number: 1, value }] });
    expect(saved).toMatchObject({ ok: true, data: { ok: true } });
    expect((await textsOf(student, attemptId))?.[1]).toHaveLength(WRITING_MAX);
  });

  it.each(HOSTILE_STRINGS)("keeps the text %s as plain text", async (text) => {
    const attemptId = await startedAs(student);
    await saveMyWriting({ attemptId, answers: [{ number: 1, value: text }] });
    expect(await textsOf(student, attemptId)).toEqual({ 1: text });
  });

  it("logs ids and counts with a correlation id, never the text", async () => {
    const attemptId = await startedAs(student);
    await saveMyWriting({ attemptId, answers: [{ number: 1, value: SECRET_TEXT }] });
    await submitMyAttempt({ attemptId });
    const log = captured.text();
    for (const line of ["writing saved", "correlation_id", attemptId]) expect(log).toContain(line);
    expect(log).not.toContain(SECRET_TEXT);
  });

  it("refuses a long text sent to a Reading Attempt", async () => {
    request.user = student;
    const started = await startTest({
      testId: await publishedExample("reading-express-rooftop-gardens"),
    });
    if (!started.ok || !started.data.ok) throw new Error("not started");
    const { attemptId } = started.data;
    const result = await saveMyWriting({
      attemptId,
      answers: [{ number: 1, value: "x".repeat(500) }],
    });
    expect(result).toEqual({ ok: true, data: { ok: false, reason: "too_long" } });
  });
});

describe("submitting a Writing Mock queues its Marking (ticket 31)", () => {
  afterAll(async () => {
    await (await queued.queue)?.stop({ graceful: false, wait: true });
  });

  async function onPlus(user: AccountUser): Promise<void> {
    const day = 24 * 60 * 60 * 1000;
    await recordPremiumPeriod(database().db, {
      ...{ studentId: user.id, tierRank: 1, createdBy: user.id },
      ...{ startsAt: new Date(Date.now() - day), endsAt: new Date(Date.now() + 30 * day) },
    });
  }

  it("queues a Marking for each task of a Plus Student's Writing Module Mock", async () => {
    await onPlus(student);
    const attemptId = await startedAs(student, "writing-module-academic-writing-1");
    await saveMyWriting({ attemptId, answers: [{ number: 1, value: SECRET_TEXT }] });
    expect(await submitMyAttempt({ attemptId })).toMatchObject({ ok: true, data: { ok: true } });
    expect(await attemptMarking(database().db, attemptId, new Date())).toEqual({
      state: "preparing",
    });
    const queue = await queued.queue;
    const jobs = (await queue?.fetch(MARK_WRITING.name, { batchSize: 10 })) ?? [];
    expect(jobs).toHaveLength(2);
    expect(captured.text()).toContain("marking queued");
    expect(captured.text()).not.toContain(SECRET_TEXT);
  });

  it("queues none for an Express Mock", async () => {
    await onPlus(student);
    const attemptId = await startedAs(student);
    await submitMyAttempt({ attemptId });
    expect(await attemptMarking(database().db, attemptId, new Date())).toBeNull();
  });
});

describe("who may save writing", () => {
  it("answers not found to a visitor, an Admin and another Student, saving nothing", async () => {
    const attemptId = await startedAs(student);
    for (const someone of [null, await aUser("admin"), await aUser("student")]) {
      request.user = someone;
      expect(
        await saveMyWriting({ attemptId, answers: [{ number: 1, value: "Not mine" }] }),
      ).toEqual(NOT_FOUND);
    }
    expect(await textsOf(student, attemptId)).toEqual({});
  });

  it("refuses a save from another origin", async () => {
    const attemptId = await startedAs(student);
    request.headers = new Headers({ origin: "https://evil.example" });
    expect(
      await saveMyWriting({ attemptId, answers: [{ number: 1, value: "Words" }] }),
    ).toMatchObject({ ok: false });
    expect(await textsOf(student, attemptId)).toEqual({});
  });
});

describe("refused writing", () => {
  const saves: readonly (readonly [string, Record<string, unknown>])[] = [
    ["no tasks", { answers: [] }],
    ["a missing list", {}],
    ["an unknown field", { answers: [{ number: 1, value: "A" }], words: 3 }],
    ["an unknown field in a task", { answers: [{ number: 1, value: "A", words: 1 }] }],
    ["a task number as text", { answers: [{ number: "1", value: "A" }] }],
    ["a task of 0", { answers: [{ number: 0, value: "A" }] }],
    ["a task of 3", { answers: [{ number: 3, value: "A" }] }],
    ["a text that is not text", { answers: [{ number: 1, value: 42 }] }],
    ["an over-long text", { answers: [{ number: 1, value: "A".repeat(WRITING_MAX + 1) }] }],
    ["a control character", { answers: [{ number: 1, value: "A\u0000B" }] }],
    ["a carriage return", { answers: [{ number: 1, value: "A\rB" }] }],
    ["the same task twice", { answers: [1, 1].map((number) => ({ number, value: "A" })) }],
    ["a task the Test does not have", { answers: [{ number: 2, value: "A" }] }],
  ];

  it.each(saves)("refuses a save with %s, saving nothing", async (_case, input) => {
    const attemptId = await startedAs(student);
    const result = await saveMyWriting({ attemptId, ...input });
    expect(result.ok && result.data.ok).toBe(false);
    expect(await textsOf(student, attemptId)).toEqual({});
  });

  it("refuses an Attempt id that is not one", async () => {
    for (const attemptId of ["not-an-id", ...HOSTILE_STRINGS])
      expect(
        await saveMyWriting({ attemptId, answers: [{ number: 1, value: "A" }] }),
      ).toMatchObject({ ok: false });
  });
});
