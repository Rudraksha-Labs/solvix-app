import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";

import { zipFiles } from "@/lib/zip";
import { captured } from "@tests/support/captured-logger";
import { freshTestDatabase } from "@tests/support/database";
import { fakeStorage } from "@tests/support/fake-storage";
import { formatFolders } from "@tests/support/format-checker";
import { HOSTILE_STRINGS } from "@tests/support/hostile-input";
import { playingVideos } from "@tests/support/videos";
import type { AccountUser } from "@/modules/accounts";
import { importTests } from "@/modules/question-bank";

import { previewTestAction } from "./actions";

// Ticket 29 (story 225): submitting an Admin's preview marks the answers against the Test and
// answers the Result a Max Student would see, keeping nothing. Only an Admin; a Student and a
// visitor get "not found"; another origin and bad input are refused; the log holds the Test's id
// and how many answers came, never the answers.

vi.mock("@/lib/logger/shared", () => import("@tests/support/captured-logger"));
const request = vi.hoisted((): { headers: Headers; user: AccountUser | null } => ({
  headers: new Headers(),
  user: null,
}));
vi.mock("next/headers", () => ({ headers: () => Promise.resolve(request.headers) }));
vi.mock("../../../../../_server/accounts", () => ({
  currentUser: () => Promise.resolve(request.user),
}));
const database = freshTestDatabase();
vi.mock("@/lib/db", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/db")>();
  return { ...real, getDatabase: () => database().db };
});

const ORIGIN = "http://localhost:3000";
const NOT_FOUND = { ok: true, data: { problem: "not-found" } };
const SECRET = "my secret answer";

async function aUser(role: AccountUser["role"]): Promise<AccountUser> {
  const email = `${randomUUID()}@example.com`;
  const { rows } = await database().db.execute<{ id: string }>(
    sql`INSERT INTO users (name, email, role, created_at, updated_at)
        VALUES ('Asha', ${email}, ${role}, now(), now()) RETURNING id`,
  );
  return { id: rows[0]?.id ?? "", name: "Asha", email, role, confirmed: true };
}

async function imported(name: string): Promise<string> {
  const files = formatFolders("examples").find((folder) => folder.name === name)?.files ?? {};
  const zip = zipFiles(
    Object.entries(files).map(([file, bytes]) => ({ name: `${name}/${file}`, bytes })),
  );
  const report = await importTests(database().db, fakeStorage().storage, {
    admin: { userId: request.user?.id ?? "", role: "admin" },
    ...{ zip, sourceName: "a.zip", checkVideo: playingVideos, at: new Date() },
  });
  return report.tests[0]?.testId ?? "";
}

function form(values: Record<string, string>): FormData {
  const data = new FormData();
  Object.entries(values).forEach(([name, value]) => {
    data.set(name, value);
  });
  return data;
}

const reading = (answers: readonly { number: number; value: string }[]) =>
  JSON.stringify({ module: "reading", answers });

async function attemptsKept(): Promise<number> {
  const { rows } = await database().db.execute<{ n: number }>(
    sql`select count(*)::int as n from attempts`,
  );
  return rows[0]?.n ?? -1;
}

beforeEach(async () => {
  await database().db.execute(sql`truncate tests, files, users cascade`);
  request.headers = new Headers({ origin: ORIGIN });
  request.user = await aUser("admin");
});

describe("an Admin submitting a preview", () => {
  it("is answered the Result a Max Student sees, and nothing is kept", async () => {
    const testId = await imported("reading-module-academic-reading-1");
    const answers = reading([
      { number: 1, value: "iii" },
      { number: 2, value: SECRET },
    ]);
    const answered = await previewTestAction(null, form({ testId, answers, seconds: "754" }));
    expect(answered).toMatchObject({
      ok: true,
      data: {
        ok: true,
        result: { testId, kind: "module", secondsTaken: 754, score: { right: 1 } },
      },
    });
    expect(await attemptsKept()).toBe(0);
    const log = captured.text();
    expect(log).toContain("test previewed");
    expect(log).toContain(testId);
    expect(log).not.toContain(SECRET);
    expect(log).not.toContain("iii");
  });

  it("shows a Writing Test's tasks beside their Model Answers", async () => {
    const testId = await imported("writing-module-academic-writing-1");
    const answers = JSON.stringify({ module: "writing", answers: [{ number: 1, value: SECRET }] });
    const answered = await previewTestAction(null, form({ testId, answers, seconds: "60" }));
    if (!answered?.ok || "problem" in answered.data || !answered.data.ok)
      throw new Error("refused");
    expect(answered.data.result.module).toBe("writing");
    expect(captured.text()).not.toContain(SECRET);
  });

  it("is told plainly when the Test is unknown or the answers are for another Module", async () => {
    const testId = await imported("reading-express-rooftop-gardens");
    const writing = JSON.stringify({ module: "writing", answers: [] });
    expect(await previewTestAction(null, form({ testId, answers: writing, seconds: "1" }))).toEqual(
      { ok: true, data: { ok: false, reason: "not_previewable" } },
    );
    expect(
      await previewTestAction(
        null,
        form({ testId: randomUUID(), answers: reading([]), seconds: "1" }),
      ),
    ).toEqual({ ok: true, data: { ok: false, reason: "not_found" } });
  });
});

describe("who may preview", () => {
  it.each(["student", null] as const)("answers %s with not found", async (role) => {
    const testId = await imported("reading-express-rooftop-gardens");
    request.user = role === null ? null : await aUser(role);
    expect(
      await previewTestAction(null, form({ testId, answers: reading([]), seconds: "1" })),
    ).toEqual(NOT_FOUND);
  });

  it("refuses another origin", async () => {
    const testId = await imported("reading-express-rooftop-gardens");
    request.headers = new Headers({ origin: "https://evil.example" });
    expect(
      await previewTestAction(null, form({ testId, answers: reading([]), seconds: "1" })),
    ).toMatchObject({ ok: false });
  });
});

describe("refused input", () => {
  const id = randomUUID();
  const ok = { testId: id, answers: reading([]), seconds: "1" };
  const cases: readonly (readonly [string, Record<string, string>])[] = [
    ["a missing id", { answers: ok.answers, seconds: "1" }],
    ["missing answers", { testId: id, seconds: "1" }],
    ["an unknown field", { ...ok, attemptId: id }],
    ["answers that are not JSON", { ...ok, answers: "{nope" }],
    [
      "an unknown answer field",
      {
        ...ok,
        answers: JSON.stringify({
          module: "reading",
          answers: [{ number: 1, value: "a", right: true }],
        }),
      },
    ],
    ["an over-long answer", { ...ok, answers: reading([{ number: 1, value: "a".repeat(201) }]) }],
    ["a question number out of range", { ...ok, answers: reading([{ number: 201, value: "a" }]) }],
    [
      "one question twice",
      {
        ...ok,
        answers: reading([
          { number: 1, value: "a" },
          { number: 1, value: "b" },
        ]),
      },
    ],
    [
      "too many Writing tasks",
      {
        ...ok,
        answers: JSON.stringify({
          module: "writing",
          answers: [1, 2, 3].map((number) => ({ number, value: "a" })),
        }),
      },
    ],
    [
      "an over-long Writing task",
      {
        ...ok,
        answers: JSON.stringify({
          module: "writing",
          answers: [{ number: 1, value: "a".repeat(20_001) }],
        }),
      },
    ],
    ["over-long answers", { ...ok, answers: " ".repeat(300_001) }],
    ["a Speaking preview", { ...ok, answers: JSON.stringify({ module: "speaking", answers: [] }) }],
    ["a negative time", { ...ok, seconds: "-1" }],
    ["too long a time", { ...ok, seconds: "99999" }],
    ...HOSTILE_STRINGS.map((text) => [`the id ${text}`, { ...ok, testId: text }] as const),
    ...HOSTILE_STRINGS.map((text) => [`the answers ${text}`, { ...ok, answers: text }] as const),
  ];

  it.each(cases)("refuses %s", async (_case, values) => {
    expect(await previewTestAction(null, form(values))).toMatchObject({ ok: false });
    expect(await attemptsKept()).toBe(0);
  });
});
