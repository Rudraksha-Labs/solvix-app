import { sql } from "drizzle-orm";

import { captured } from "@tests/support/captured-logger";
import { freshTestDatabase } from "@tests/support/database";
import { HOSTILE_STRINGS } from "@tests/support/hostile-input";
import type { AccountUser, RequestContext } from "@/modules/accounts";
import {
  studentAppearance,
  studentEmailChoices,
  studentGoal,
  studentProfile,
} from "@/modules/accounts";

import {
  changeMyPassword,
  logOutMyOtherDevices,
  saveMyAnimations,
  saveMyEmails,
  saveMyGoal,
  saveMyName,
} from "./actions";

// Ticket 12: the Student's Settings actions. Each is a Student action (same origin, a strict
// schema, a logged-in Student) and changes only the Student's own account: there is no id to
// send, so another Student's account cannot be named. A visitor and an Admin are refused.

vi.mock("@/lib/logger/shared", () => import("@tests/support/captured-logger"));
type Call = { call: string; input: unknown; correlationId: string };
const request = vi.hoisted((): { headers: Headers; user: AccountUser | null; calls: Call[] } => ({
  headers: new Headers(),
  user: null,
  calls: [],
}));
vi.mock("next/headers", () => ({ headers: () => Promise.resolve(request.headers) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("../../_server/accounts", () => ({
  currentUser: () => Promise.resolve(request.user),
  browserContext: (correlationId: string) =>
    Promise.resolve({ headers: request.headers, correlationId }),
  accounts: () => ({
    changePassword: (input: unknown, context: RequestContext) => {
      request.calls.push({ call: "changePassword", input, correlationId: context.correlationId });
      return Promise.resolve({ ok: true });
    },
    logOutOtherDevices: (context: RequestContext) => {
      request.calls.push({ call: "logOut", input: null, correlationId: context.correlationId });
      return Promise.resolve({ ok: true, loggedOut: 2 });
    },
  }),
}));
const database = freshTestDatabase();
vi.mock("@/lib/db", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/db")>();
  return { ...real, getDatabase: () => database().db };
});

const ORIGIN = "http://localhost:3000";
const PASSWORDS = { currentPassword: "correct-horse-1", newPassword: "brand-new-horse-2" };
let counter = 0;

/** A Student stored in the database, as the request's logged-in user. */
async function aStudent(role: AccountUser["role"] = "student"): Promise<AccountUser> {
  counter += 1;
  const email = `actions${String(counter)}@example.com`;
  const { rows } = await database().db.execute<{ id: string }>(
    sql`INSERT INTO users (name, email, role, created_at, updated_at)
        VALUES ('Sita Gurung', ${email}, ${role}, now(), now()) RETURNING id`,
  );
  return { id: rows[0]?.id ?? "", name: "Sita Gurung", email, role, confirmed: true };
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-03T06:00:00Z"));
  request.headers = new Headers({ origin: ORIGIN });
  request.user = await aStudent();
  request.calls = [];
});

afterEach(() => {
  vi.useRealTimers();
});

const me = (): string => request.user?.id ?? "";

describe("the Student's own changes", () => {
  it("saves the name", async () => {
    expect(await saveMyName({ name: "Sita Rai" })).toEqual({
      ok: true,
      data: { ok: true, name: "Sita Rai" },
    });
    expect(await studentProfile(database().db, me())).toMatchObject({ name: "Sita Rai" });
    expect(captured.text()).toContain("name changed");
    expect(captured.text()).not.toContain("Sita Rai");
  });

  it("saves the Goal", async () => {
    const goal = { targetBand: "7.0", examDate: "2027-01-24" };
    expect(await saveMyGoal(goal)).toEqual({
      ok: true,
      data: { ok: true, goal: { targetBand: 7, examDate: "2027-01-24" } },
    });
    expect(await studentGoal(database().db, me())).toEqual({
      targetBand: 7,
      examDate: "2027-01-24",
    });
  });

  it("refuses a Goal date that is not in the future, and keeps the old one", async () => {
    expect(await saveMyGoal({ targetBand: "7.0", examDate: "2026-12-01" })).toEqual({
      ok: true,
      data: { ok: false, reason: "invalid" },
    });
    expect(await studentGoal(database().db, me())).toEqual({ targetBand: null, examDate: null });
  });

  it("saves the Animations switch and the new Tests email", async () => {
    expect(await saveMyAnimations({ animations: false })).toMatchObject({ data: { ok: true } });
    expect(await saveMyEmails({ newTests: true })).toMatchObject({ data: { ok: true } });
    expect(await studentAppearance(database().db, me())).toEqual({
      theme: null,
      animations: false,
    });
    expect(await studentEmailChoices(database().db, me())).toEqual({ newTests: true });
  });

  it("changes the password through Accounts, with the request's correlation id", async () => {
    expect(await changeMyPassword(PASSWORDS)).toEqual({ ok: true, data: { ok: true } });
    expect(request.calls.map(({ call, input }) => ({ call, input }))).toEqual([
      { call: "changePassword", input: PASSWORDS },
    ]);
    expect(request.calls[0]?.correlationId).toMatch(/^[0-9a-f-]{36}$/);
    expect(captured.text()).toContain("password changed");
    expect(captured.text()).not.toContain(PASSWORDS.newPassword);
    expect(captured.text()).not.toContain(PASSWORDS.currentPassword);
  });

  it("logs out of the other devices", async () => {
    expect(await logOutMyOtherDevices({})).toEqual({
      ok: true,
      data: { ok: true, loggedOut: 2 },
    });
  });
});

describe("who may change Settings", () => {
  const every = [
    () => saveMyName({ name: "Changed" }),
    () => saveMyGoal({ targetBand: "7.0", examDate: "" }),
    () => saveMyAnimations({ animations: false }),
    () => saveMyEmails({ newTests: true }),
    () => changeMyPassword(PASSWORDS),
    () => logOutMyOtherDevices({}),
  ];

  it.each([
    ["a visitor", null],
    ["an Admin", "admin"],
  ] as const)("refuses %s, changing nothing", async (_who, role) => {
    const admin = role === null ? null : await aStudent(role);
    request.user = admin;
    for (const call of every) {
      expect(await call()).toEqual({ ok: true, data: { ok: false, reason: "not-found" } });
    }
    expect(request.calls).toEqual([]);
    if (admin !== null) {
      const { rows } = await database().db.execute<{ name: string; animations: boolean }>(
        sql`SELECT name, animations FROM users WHERE id = ${admin.id}`,
      );
      expect(rows).toEqual([{ name: "Sita Gurung", animations: true }]);
    }
  });

  it("refuses every change from another origin", async () => {
    request.headers = new Headers({ origin: "https://evil.example" });
    for (const call of every) expect(await call()).toMatchObject({ ok: false });
    expect(await studentProfile(database().db, me())).toMatchObject({ name: "Sita Gurung" });
  });

  it("never names another Student: an id sent along is refused", async () => {
    const other = await aStudent();
    expect(await saveMyName({ name: "Changed", id: other.id })).toMatchObject({ ok: false });
    expect(await saveMyEmails({ newTests: true, studentId: other.id })).toMatchObject({
      ok: false,
    });
    expect(await studentProfile(database().db, other.id)).toMatchObject({ name: "Sita Gurung" });
  });
});

describe("refused input", () => {
  const cases: readonly (readonly [string, () => Promise<unknown>])[] = [
    ["a name of the wrong type", () => saveMyName({ name: 5 })],
    ["a missing name", () => saveMyName({})],
    ["an over-long name", () => saveMyName({ name: "a".repeat(101) })],
    ["a Goal band of the wrong type", () => saveMyGoal({ targetBand: 7, examDate: "" })],
    ["an over-long exam date", () => saveMyGoal({ targetBand: "", examDate: "1".repeat(50) })],
    ["an unknown Goal field", () => saveMyGoal({ targetBand: "", examDate: "", days: 3 })],
    ["an animations switch as text", () => saveMyAnimations({ animations: "off" })],
    ["an unknown email", () => saveMyEmails({ newTests: true, marking: false })],
    ["a missing new password", () => changeMyPassword({ currentPassword: "x" })],
    ["an unknown password field", () => changeMyPassword({ ...PASSWORDS, other: true })],
    ["anything sent to log out", () => logOutMyOtherDevices({ all: true })],
    // Markup is refused; other hostile text is a name like any other, kept as plain data.
    ...HOSTILE_STRINGS.filter((text) => /[<>]/.test(text)).map(
      (text) => [`the name ${text}`, () => saveMyName({ name: text })] as const,
    ),
    ...HOSTILE_STRINGS.map(
      (text) =>
        [`the Goal ${text}`, () => saveMyGoal({ targetBand: text, examDate: text })] as const,
    ),
  ];

  it.each(cases)("refuses %s, storing nothing", async (_case, call) => {
    const answer = await call();
    const refused =
      typeof answer === "object" &&
      answer !== null &&
      (("ok" in answer && answer.ok === false) ||
        ("data" in answer && JSON.stringify(answer.data).includes('"ok":false')));
    expect(refused).toBe(true);
    expect(request.calls).toEqual([]);
    expect(await studentProfile(database().db, me())).toMatchObject({ name: "Sita Gurung" });
    expect(await studentGoal(database().db, me())).toEqual({ targetBand: null, examDate: null });
  });
});

describe("the log", () => {
  it("names what happened and its outcome, never what was typed", async () => {
    await saveMyGoal({ targetBand: "7.5", examDate: "2027-01-24" });
    await saveMyEmails({ newTests: true });
    const text = captured.text();
    expect(text).toContain("goal saved");
    expect(text).toContain("email choices saved");
    expect(text).not.toContain("2027-01-24");
  });
});
