import { randomBytes, randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";

import { adminActionsAbout } from "@/lib/admin-actions";
import { sealSecret } from "@/lib/security";
import { zipFiles } from "@/lib/zip";
import type { AccountUser } from "@/modules/accounts";
import { saveAnswers, startAttempt, submitAttempt } from "@/modules/attempts";
import { listNotifications } from "@/modules/notifications";
import {
  askForMarking,
  failedMarkings,
  flaggedMarkings,
  MARK_WRITING,
  markingToRead,
  markWritingJob,
} from "@/modules/marking";
import { recordPremiumPeriod } from "@/modules/premium";
import { importTests, publishTest } from "@/modules/question-bank";
import { changeAiProvider } from "@/modules/settings";
import { captured } from "@tests/support/captured-logger";
import { freshTestDatabase } from "@tests/support/database";
import { fakeAiProvider } from "@tests/support/fake-ai-provider";
import { fakeStorage } from "@tests/support/fake-storage";
import { formatFolders } from "@tests/support/format-checker";
import { HOSTILE_STRINGS } from "@tests/support/hostile-input";
import { memoryLogger } from "@tests/support/memory-logger";
import { playingVideos } from "@tests/support/videos";

import { changeBandAction, keepBandAction, runAgainAction } from "./actions";

// Ticket 32 (stories 249, 250 and 252): the AI Marking page's actions. Only an Admin may run a
// failed Marking again, keep a flagged band or change it; a Student and a visitor get "not
// found"; input is checked on the server; the log holds no reason, band, name or answer.

vi.mock("@/lib/logger/shared", () => import("@tests/support/captured-logger"));
const request = vi.hoisted((): { headers: Headers; user: AccountUser | null } => ({
  headers: new Headers(),
  user: null,
}));
const queued = vi.hoisted((): string[] => []);
vi.mock("next/headers", () => ({ headers: () => Promise.resolve(request.headers) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("../../../_server/accounts", () => ({
  currentUser: () => Promise.resolve(request.user),
}));
vi.mock("../../../_server/marking", () => ({
  queueMarkingAgain: (markingId: string) => {
    queued.push(markingId);
    return Promise.resolve();
  },
}));
const database = freshTestDatabase();
vi.mock("@/lib/db", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/db")>();
  return { ...real, getDatabase: () => database().db };
});

const ORIGIN = "http://localhost:3000";
const NOT_FOUND = { ok: true, data: { problem: "not-found" } };
const SEALING_KEY = randomBytes(32);
const NOW = new Date("2026-12-10T06:00:00Z");
const ANSWER_1 =
  "The chart shows how many people used buses, trains and cars in one city over ten years, and buses grew the most.";
const ANSWER_2 =
  "Some people think cities should ban cars. I partly agree.\n\nFirstly, the air would be cleaner. However, some people need a car for work.";
const REASON = "Lexical Resource reads closer to 7.0 here.";
let counter = 0;
let testId = "";
let admin: AccountUser;

async function aUser(role: AccountUser["role"], name = "Sita Gurung"): Promise<AccountUser> {
  counter += 1;
  const email = `marker${String(counter)}@example.com`;
  const { rows } = await database().db.execute<{ id: string }>(
    sql`INSERT INTO users (name, email, role, created_at, updated_at)
        VALUES (${name}, ${email}, ${role}, now(), now()) RETURNING id`,
  );
  return { id: rows[0]?.id ?? "", name, email, role, confirmed: true };
}

function form(values: Record<string, string>): FormData {
  const data = new FormData();
  Object.entries(values).forEach(([name, value]) => {
    data.set(name, value);
  });
  return data;
}

async function publishedWriting(): Promise<string> {
  const folder = formatFolders("examples").find(
    (item) => item.name === "writing-module-academic-writing-1",
  );
  if (folder === undefined) throw new Error("no example");
  const report = await importTests(database().db, fakeStorage().storage, {
    admin: { userId: admin.id, role: "admin" },
    zip: zipFiles(
      Object.entries(folder.files).map(([file, bytes]) => ({ name: `w/${file}`, bytes })),
    ),
    sourceName: "writing.zip",
    checkVideo: playingVideos,
    at: NOW,
  });
  const id = report.tests[0]?.testId ?? "";
  await publishTest(database().db, { adminId: admin.id, testId: id, at: NOW });
  return id;
}

/** A Plus Student's submitted Writing Module Mock, with a waiting Marking for each task. */
async function submittedWriting(): Promise<{ studentId: string; markingIds: readonly string[] }> {
  const studentId = (await aUser("student", "Kabita Magar")).id;
  const period = { studentId, tierRank: 1 as const, startsAt: NOW, endsAt: new Date("2027-01-10") };
  await recordPremiumPeriod(database().db, { ...period, createdBy: admin.id });
  const started = await startAttempt(database().db, { studentId, testId, at: NOW });
  if (!started.ok) throw new Error("not started");
  const { attemptId } = started;
  const answers = [ANSWER_1, ANSWER_2].map((value, index) => ({ number: index + 1, value }));
  await saveAnswers(database().db, { studentId, attemptId, answers, at: NOW });
  await submitAttempt(database().db, { studentId, attemptId, at: NOW });
  return {
    studentId,
    markingIds: await askForMarking(database().db, { studentId, attemptId }, NOW),
  };
}

/** Marks them with the fake provider, its second marking lower on Lexical Resource: flagged. */
async function markAll(markingIds: readonly string[], connect = fakeAiProvider()): Promise<void> {
  let call = 0;
  connect.answerWith((question) => {
    if (question.id === "tr-4a" || question.id === "ta-4a") call += 1;
    const top = question.id.startsWith("lr-") && call % 2 === 0 ? 5 : 7;
    return Number(/-(\d)[ab]$/.exec(question.id)?.[1] ?? 0) <= top;
  });
  const job = markWritingJob({
    db: database().db,
    provider: { connect: connect.connect, sealingKey: SEALING_KEY },
    now: () => NOW,
    sleep: () => Promise.resolve(),
    mailReady: () => Promise.resolve(),
    otherBands: () => Promise.resolve({ reading: null, listening: null }),
    markAgain: () => Promise.resolve(),
  });
  for (const markingId of markingIds)
    await job
      .handle(MARK_WRITING.envelope({ markingId }, randomUUID()), memoryLogger().logger)
      .catch(() => "tried again later");
}

async function flagged(): Promise<{ studentId: string; markingId: string }> {
  const { studentId, markingIds } = await submittedWriting();
  await markAll(markingIds);
  const markingId = markingIds[1] ?? "";
  const read = await markingToRead(database().db, markingId);
  if (read?.disagreed.length !== 1) throw new Error("not flagged");
  return { studentId, markingId };
}

beforeAll(async () => {
  admin = await aUser("admin", "Bikash Admin");
  testId = await publishedWriting();
  const draft = {
    provider: "openai",
    model: "gpt-4o-2024-08-06",
    callsPerMinute: "600",
    newKey: "sk-test-0123456789abcdefWXYZ",
  };
  const seal = (plain: string): string => sealSecret(plain, SEALING_KEY);
  await changeAiProvider(database().db, { draft, admin, seal });
});

beforeEach(() => {
  request.headers = new Headers({ origin: ORIGIN });
  request.user = admin;
  queued.length = 0;
});

describe("an Admin on the AI Marking page", () => {
  it("keeps a flagged band, and the log says the outcome only", async () => {
    const { markingId } = await flagged();
    expect(await keepBandAction(null, form({ markingId }))).toEqual({
      ok: true,
      data: { ok: true },
    });
    const read = await flaggedMarkings(database().db);
    expect(read.toRead.map((item) => item.markingId)).not.toContain(markingId);
    expect(captured.text()).toContain("flagged marking kept");
  });

  it("changes a flagged band with a reason the Student reads, never logged", async () => {
    const { markingId, studentId } = await flagged();
    const answer = await changeBandAction(null, form({ markingId, band: "7.0", reason: REASON }));
    expect(answer).toEqual({ ok: true, data: { ok: true, from: 5.5, to: 7 } });
    const told = await listNotifications(database().db, studentId);
    expect(told.find((item) => item.kind === "band")?.text).toContain(REASON);
    expect(await adminActionsAbout(database().db, "marking", markingId)).toEqual([
      expect.objectContaining({ adminId: admin.id, reason: REASON }),
    ]);
    expect(captured.text()).toContain("flagged marking band changed");
    expect(captured.text()).not.toContain("closer to 7.0");
    expect(captured.text()).not.toContain("Kabita");
  });

  it("runs a failed Marking again and queues it", async () => {
    const { markingIds } = await submittedWriting();
    const failing = fakeAiProvider();
    for (let tried = 0; tried < 6; tried += 1) {
      failing.failNext({ kind: "timeout" });
      await markAll(markingIds.slice(1), failing);
    }
    const markingId = markingIds[1] ?? "";
    expect((await failedMarkings(database().db)).map((item) => item.markingId)).toContain(
      markingId,
    );
    expect(await runAgainAction(null, form({ markingId }))).toEqual({
      ok: true,
      data: { ok: true },
    });
    expect(queued).toEqual([markingId]);
    expect(await runAgainAction(null, form({ markingId }))).toEqual({
      ok: true,
      data: { ok: false, reason: "not-failed" },
    });
    expect(queued).toEqual([markingId]);
  });
});

describe("who may act on Markings (story 178)", () => {
  it.each([
    ["a visitor", null],
    ["a Student", "student"],
  ] as const)("refuses %s with not found, changing nothing", async (_who, role) => {
    const { markingId } = await flagged();
    request.user = role === null ? null : await aUser(role);
    expect(await keepBandAction(null, form({ markingId }))).toEqual(NOT_FOUND);
    expect(await changeBandAction(null, form({ markingId, band: "7.0", reason: REASON }))).toEqual(
      NOT_FOUND,
    );
    expect(await runAgainAction(null, form({ markingId }))).toEqual(NOT_FOUND);
    expect((await markingToRead(database().db, markingId))?.read).toBeNull();
    expect(queued).toEqual([]);
  });

  it("refuses an act from another origin", async () => {
    const { markingId } = await flagged();
    request.headers = new Headers({ origin: "https://evil.example" });
    expect(await keepBandAction(null, form({ markingId }))).toMatchObject({ ok: false });
    expect(
      await changeBandAction(null, form({ markingId, band: "7.0", reason: REASON })),
    ).toMatchObject({ ok: false });
    expect(await runAgainAction(null, form({ markingId }))).toMatchObject({ ok: false });
    expect((await markingToRead(database().db, markingId))?.read).toBeNull();
  });
});

describe("refused input", () => {
  const cases: readonly (readonly [string, Record<string, string>])[] = [
    ["a missing band", { reason: REASON }],
    ["a band above 9", { band: "9.5", reason: REASON }],
    ["a band not in half steps", { band: "6.3", reason: REASON }],
    ["a band that is not a number", { band: "seven", reason: REASON }],
    ["a missing reason", { band: "7.0" }],
    ["a short reason", { band: "7.0", reason: "no" }],
    ["an over-long reason", { band: "7.0", reason: "x".repeat(201) }],
    ["an unknown field", { band: "7.0", reason: REASON, adminId: randomUUID() }],
    ...HOSTILE_STRINGS.filter((text) => /[<>]/.test(text)).map(
      (text) => [`the reason ${text}`, { band: "7.0", reason: text }] as const,
    ),
  ];

  it.each(cases)("refuses %s, changing nothing", async (_case, values) => {
    const { markingId } = await flagged();
    const answer = await changeBandAction(null, form({ markingId, ...values }));
    expect(answer?.ok).toBe(false);
    expect((await markingToRead(database().db, markingId))?.change).toBeNull();
  });

  it("keeps SQL-shaped words in a reason as plain text", async () => {
    const { markingId } = await flagged();
    const reason = "'; DROP TABLE markings; --";
    const answer = await changeBandAction(null, form({ markingId, band: "6.5", reason }));
    expect(answer).toMatchObject({ ok: true, data: { ok: true } });
    expect((await markingToRead(database().db, markingId))?.change?.reason).toBe(reason);
  });

  it("refuses an id that is not one, and an unknown field", async () => {
    const { markingId } = await flagged();
    expect(await keepBandAction(null, form({ markingId: "1 OR 1=1" }))).toMatchObject({
      ok: false,
    });
    expect(await keepBandAction(null, form({ markingId, band: "9.0" }))).toMatchObject({
      ok: false,
    });
    expect(await runAgainAction(null, form({ markingId: "x" }))).toMatchObject({ ok: false });
  });
});
