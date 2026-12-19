import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";

import { zipFiles } from "@/lib/zip";
import { captured } from "@tests/support/captured-logger";
import { freshTestDatabase } from "@tests/support/database";
import { fakeStorage, type FakeStorage } from "@tests/support/fake-storage";
import { HOSTILE_STRINGS } from "@tests/support/hostile-input";
import { PLAYING, videosSaying, type FakeVideos } from "@tests/support/videos";
import type { AccountUser } from "@/modules/accounts";
import { importTests, testForAdmin } from "@/modules/question-bank";

import { checkRecordingsAction } from "./actions";

// Ticket 26 (story 220): "Check the recordings again" on a Listening Test's page. Only an Admin
// may use it; a Student and a visitor get "not found"; another origin is refused; input is checked
// on the server; YouTube is asked through its port, never from a test; the log holds the Test's id
// and counts only.

vi.mock("@/lib/logger/shared", () => import("@tests/support/captured-logger"));
const request = vi.hoisted((): { headers: Headers; user: AccountUser | null } => ({
  headers: new Headers(),
  user: null,
}));
vi.mock("next/headers", () => ({ headers: () => Promise.resolve(request.headers) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("../../../_server/accounts", () => ({
  currentUser: () => Promise.resolve(request.user),
}));
vi.mock("../../../_server/question-bank", () => ({ queueNewTestsMail: () => Promise.resolve() }));
const database = freshTestDatabase();
vi.mock("@/lib/db", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/db")>();
  return { ...real, getDatabase: () => database().db };
});
const store = vi.hoisted((): { current: FakeStorage | null } => ({ current: null }));
vi.mock("@/modules/files", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/modules/files")>();
  return { ...real, fileStorage: () => store.current?.storage ?? real.fileStorage() };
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

const LISTENING = {
  format: 2,
  module: "listening",
  kind: "express",
  title: "Joining the library",
  listening: {
    recording: { youtube: "abcdefghijk" },
    parts: [
      {
        from: "0:00",
        to: "4:00",
        groups: [
          {
            type: "multiple_choice",
            instruction: "Choose the correct letter, A, B or C.",
            questions: [1, 2, 3].map((number) => ({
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

async function imported(): Promise<string> {
  const admin = { userId: request.user?.id ?? "", role: "admin" as const };
  const report = await importTests(database().db, store.current?.storage ?? fakeStorage().storage, {
    admin,
    zip: zipFiles([
      { name: "l/test.json", bytes: new TextEncoder().encode(JSON.stringify(LISTENING)) },
    ]),
    sourceName: "l.zip",
    checkVideo: videosSaying({ abcdefghijk: { state: "unknown" } }).check,
    at: new Date(),
  });
  const testId = report.tests[0]?.testId;
  if (typeof testId !== "string") throw new Error(JSON.stringify(report.tests[0]?.problems));
  return testId;
}

beforeEach(async () => {
  await database().db.execute(sql`truncate tests, files, recording_checks, users cascade`);
  request.headers = new Headers({ origin: ORIGIN });
  request.user = await aUser("admin");
  store.current = fakeStorage();
  youtube.current = videosSaying();
});

describe("an Admin checking a Listening Test's recordings again", () => {
  it("asks YouTube again and says how many play; the Test can then be published", async () => {
    const testId = await imported();
    expect((await testForAdmin(database().db, testId))?.recording).toBe("unchecked");
    expect(await checkRecordingsAction(null, asked({ testId }))).toEqual({
      ok: true,
      data: { ok: true, plays: 1, broken: 0, unchecked: 0 },
    });
    expect(youtube.current?.asked()).toEqual(["abcdefghijk"]);
    expect((await testForAdmin(database().db, testId))?.recording).toBe("plays");
    const log = captured.text();
    expect(log).toContain("recordings checked");
    expect(log).toContain(testId);
    expect(log).toContain("correlation_id");
    expect(log).not.toContain("abcdefghijk");
    expect(log).not.toContain("Joining");
  });

  it("says when a recording cannot be played, or YouTube could not be asked", async () => {
    const testId = await imported();
    youtube.current?.set("abcdefghijk", { state: "unknown" });
    expect(await checkRecordingsAction(null, asked({ testId }))).toMatchObject({
      data: { ok: true, plays: 0, broken: 0, unchecked: 1 },
    });
    youtube.current?.set("abcdefghijk", { state: "broken", problem: "gone" });
    expect(await checkRecordingsAction(null, asked({ testId }))).toMatchObject({
      data: { ok: true, plays: 0, broken: 1, unchecked: 0 },
    });
    youtube.current?.set("abcdefghijk", PLAYING);
  });

  it("answers an unknown Test plainly", async () => {
    expect(await checkRecordingsAction(null, asked({ testId: randomUUID() }))).toEqual({
      ok: true,
      data: { ok: false, reason: "not_found" },
    });
  });
});

describe("who may check recordings", () => {
  it.each([
    ["a visitor", null],
    ["a Student", "student"],
  ] as const)("refuses %s with not found, asking YouTube nothing", async (_who, role) => {
    const testId = await imported();
    request.user = role === null ? null : await aUser(role);
    expect(await checkRecordingsAction(null, asked({ testId }))).toEqual(NOT_FOUND);
    expect(youtube.current?.asked()).toEqual([]);
  });

  it("refuses another origin", async () => {
    const testId = await imported();
    request.headers = new Headers({ origin: "https://evil.example" });
    expect(await checkRecordingsAction(null, asked({ testId }))).toMatchObject({ ok: false });
    expect(youtube.current?.asked()).toEqual([]);
  });
});

describe("refused input", () => {
  const cases: readonly (readonly [string, Record<string, string>])[] = [
    ["a missing id", {}],
    ["an unknown field", { testId: randomUUID(), videoId: "abcdefghijk" }],
    ["an over-long id", { testId: "a".repeat(5000) }],
    ...HOSTILE_STRINGS.map((text) => [`the id ${text}`, { testId: text }] as const),
  ];

  it.each(cases)("refuses %s, asking YouTube nothing", async (_case, values) => {
    expect(await checkRecordingsAction(null, asked(values))).toMatchObject({ ok: false });
    expect(youtube.current?.asked()).toEqual([]);
  });
});
