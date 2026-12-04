import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";

import { blankWork, changeTop } from "@/lib/test-form";
import { captured } from "@tests/support/captured-logger";
import { freshTestDatabase } from "@tests/support/database";
import { HOSTILE_STRINGS } from "@tests/support/hostile-input";
import { PLAYING, videosSaying, type FakeVideos } from "@tests/support/videos";
import type { AccountUser } from "@/modules/accounts";
import { testWorkFor } from "@/modules/question-bank";

import { checkLinkAction, createTestAction, saveTestWorkAction } from "./form-actions";

// Ticket 29 (stories 215, 220 and 223): starting a Test by hand, saving the form, and checking a
// YouTube link. Only an Admin may use them; a Student and a visitor get "not found"; another
// origin is refused; input is checked on the server; the log holds the Test's id and what
// happened, never what was typed.

vi.mock("@/lib/logger/shared", () => import("@tests/support/captured-logger"));
const request = vi.hoisted((): { headers: Headers; user: AccountUser | null } => ({
  headers: new Headers(),
  user: null,
}));
vi.mock("next/headers", () => ({ headers: () => Promise.resolve(request.headers) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
const navigation = vi.hoisted(() => ({
  redirect: vi.fn((to: string): never => {
    throw new Error(`NEXT_REDIRECT ${to}`);
  }),
}));
vi.mock("next/navigation", async (importOriginal) => {
  const real = await importOriginal<typeof import("next/navigation")>();
  return { ...real, redirect: navigation.redirect, unstable_rethrow: vi.fn() };
});
vi.mock("../../../_server/accounts", () => ({
  currentUser: () => Promise.resolve(request.user),
}));
const database = freshTestDatabase();
vi.mock("@/lib/db", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/db")>();
  return { ...real, getDatabase: () => database().db };
});
const youtube = vi.hoisted((): { current: FakeVideos | null } => ({ current: null }));
vi.mock("@/modules/question-bank", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/modules/question-bank")>();
  const check: typeof real.videoCheck = () => (id) =>
    youtube.current?.check(id) ?? Promise.reject(new Error("YouTube was not faked"));
  return { ...real, videoCheck: check };
});

const ORIGIN = "http://localhost:3000";
const NOT_FOUND = { ok: true, data: { problem: "not-found" } };
const VIDEO = "abcdefghijk";

async function aUser(role: AccountUser["role"]): Promise<AccountUser> {
  const email = `${randomUUID()}@example.com`;
  const { rows } = await database().db.execute<{ id: string }>(
    sql`INSERT INTO users (name, email, role, created_at, updated_at)
        VALUES ('Asha', ${email}, ${role}, now(), now()) RETURNING id`,
  );
  return { id: rows[0]?.id ?? "", name: "Asha", email, role, confirmed: true };
}

const asked = (values: Record<string, string>): FormData => {
  const data = new FormData();
  Object.entries(values).forEach(([name, value]) => {
    data.set(name, value);
  });
  return data;
};

/** Starts a Test through the action, answering its id from where it sends the Admin. */
async function started(module = "listening", kind = "express"): Promise<string> {
  await createTestAction(null, asked({ module, kind }));
  const to = navigation.redirect.mock.calls.at(-1)?.[0] ?? "";
  return /\/admin\/tests\/([0-9a-f-]{36})\/edit$/.exec(to)?.[1] ?? "";
}

async function testCount(): Promise<number> {
  const { rows } = await database().db.execute<{ n: number }>(
    sql`SELECT count(*)::int AS n FROM tests`,
  );
  return rows[0]?.n ?? 0;
}

beforeEach(async () => {
  await database().db.execute(sql`truncate tests, recording_checks, users cascade`);
  request.headers = new Headers({ origin: ORIGIN });
  request.user = await aUser("admin");
  youtube.current = videosSaying({ [VIDEO]: PLAYING });
  navigation.redirect.mockClear();
});

describe("an Admin starting a Test and saving its form", () => {
  it("starts a Draft of the chosen Module and Test Kind and opens its form", async () => {
    const id = await started("reading", "module");
    const test = await testWorkFor(database().db, id);
    expect(test).toMatchObject({
      module: "reading",
      kind: "module",
      state: "draft",
      version: null,
    });
    expect(test?.work).toEqual(blankWork("reading", "module"));
    expect(captured.text()).toContain("test made by hand");
  });

  it("keeps the work even while unfinished, answering what is missing", async () => {
    const id = await started();
    const work = changeTop(blankWork("listening", "express"), { title: "A private title" });
    const answer = await saveTestWorkAction(
      null,
      asked({ testId: id, work: JSON.stringify(work) }),
    );
    expect(answer).toMatchObject({ ok: true, data: { ok: true, version: null } });
    expect(
      answer?.ok === true && "problems" in answer.data ? answer.data.problems.length : 0,
    ).toBeGreaterThan(0);
    expect((await testWorkFor(database().db, id))?.work?.title).toBe("A private title");
    const log = captured.text();
    expect(log).toContain("test form saved");
    expect(log).toContain(id);
    expect(log).not.toContain("A private title");
  });

  it("refuses to change the Module or Test Kind", async () => {
    const id = await started();
    const work = blankWork("reading", "express");
    expect(
      await saveTestWorkAction(null, asked({ testId: id, work: JSON.stringify(work) })),
    ).toEqual({
      ok: true,
      data: { ok: false, reason: "locked" },
    });
  });

  it("checks a YouTube link now and says what it found", async () => {
    const id = await started();
    expect(await checkLinkAction(null, asked({ testId: id, videoId: VIDEO }))).toMatchObject({
      ok: true,
      data: { ok: true, facts: { state: "plays" } },
    });
    expect(youtube.current?.asked()).toEqual([VIDEO]);
    expect(await checkLinkAction(null, asked({ testId: randomUUID(), videoId: VIDEO }))).toEqual({
      ok: true,
      data: { ok: false, reason: "not_found" },
    });
  });
});

describe("who may use the form", () => {
  it.each([
    ["a visitor", null],
    ["a Student", "student"],
  ] as const)("refuses %s with not found, changing nothing", async (_who, role) => {
    const id = await started();
    request.user = role === null ? null : await aUser(role);
    const work = JSON.stringify(blankWork("listening", "express"));
    expect(await createTestAction(null, asked({ module: "reading", kind: "express" }))).toEqual(
      NOT_FOUND,
    );
    expect(await saveTestWorkAction(null, asked({ testId: id, work }))).toEqual(NOT_FOUND);
    expect(await checkLinkAction(null, asked({ testId: id, videoId: VIDEO }))).toEqual(NOT_FOUND);
    expect(await testCount()).toBe(1);
    expect(youtube.current?.asked()).toEqual([]);
  });

  it("refuses another origin", async () => {
    const id = await started();
    request.headers = new Headers({ origin: "https://evil.example" });
    const work = JSON.stringify(blankWork("listening", "express"));
    expect(
      await createTestAction(null, asked({ module: "reading", kind: "express" })),
    ).toMatchObject({ ok: false });
    expect(await saveTestWorkAction(null, asked({ testId: id, work }))).toMatchObject({
      ok: false,
    });
    expect(await checkLinkAction(null, asked({ testId: id, videoId: VIDEO }))).toMatchObject({
      ok: false,
    });
    expect(await testCount()).toBe(1);
  });
});

describe("refused input", () => {
  const save: readonly (readonly [string, (id: string) => Record<string, string>])[] = [
    ["work that is not JSON", (id) => ({ testId: id, work: "{not json" })],
    [
      "work with an unknown field",
      (id) => ({
        testId: id,
        work: JSON.stringify({ ...blankWork("listening", "express"), extra: 1 }),
      }),
    ],
    [
      "a title too long",
      (id) => ({
        testId: id,
        work: JSON.stringify(
          changeTop(blankWork("listening", "express"), { title: "x".repeat(201) }),
        ),
      }),
    ],
    ["work far too large", (id) => ({ testId: id, work: "x".repeat(700_000) })],
    ["an unknown field", (id) => ({ testId: id, work: "{}", other: "1" })],
    ...HOSTILE_STRINGS.map(
      (text) => [`the id ${text}`, () => ({ testId: text, work: "{}" })] as const,
    ),
  ];

  it.each(save)("refuses saving %s", async (_case, values) => {
    const id = await started();
    expect(await saveTestWorkAction(null, asked(values(id)))).toMatchObject({ ok: false });
    expect((await testWorkFor(database().db, id))?.work).toEqual(blankWork("listening", "express"));
  });

  it.each([
    ["Speaking", { module: "speaking", kind: "express" }],
    ["an unknown Test Kind", { module: "reading", kind: "weekly" }],
    ["a missing Module", { kind: "express" }],
  ])("refuses starting with %s", async (_case, values) => {
    expect(await createTestAction(null, asked(values))).toMatchObject({ ok: false });
    expect(await testCount()).toBe(0);
  });

  it.each(["short", "a".repeat(12), "<script>x</script>", ...HOSTILE_STRINGS])(
    "refuses checking the video id %s, asking YouTube nothing",
    async (videoId) => {
      const id = await started();
      expect(await checkLinkAction(null, asked({ testId: id, videoId }))).toMatchObject({
        ok: false,
      });
      expect(youtube.current?.asked()).toEqual([]);
    },
  );
});
