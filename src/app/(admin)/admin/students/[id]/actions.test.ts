import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";

import { adminActionsAbout } from "@/lib/admin-actions";
import type { AccountUser } from "@/modules/accounts";
import { recordPremiumPeriod, studentPeriods, tierAt } from "@/modules/premium";
import { captured } from "@tests/support/captured-logger";
import { freshTestDatabase } from "@tests/support/database";
import { HOSTILE_STRINGS } from "@tests/support/hostile-input";

import { changePremiumEndAction, endPremiumAction, turnPremiumOnAction } from "./actions";

// Ticket 38 (stories 185 and 186): an Admin turns a Student's Premium on, ends it or moves its
// end, each with a reason. Only an Admin may; a Student and a visitor get "not found"; another
// origin is refused; an unknown Student is "not found"; the log holds no note, reason or name.

vi.mock("@/lib/logger/shared", () => import("@tests/support/captured-logger"));
const request = vi.hoisted((): { headers: Headers; user: AccountUser | null } => ({
  headers: new Headers(),
  user: null,
}));
vi.mock("next/headers", () => ({ headers: () => Promise.resolve(request.headers) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("../../../../_server/accounts", () => ({
  currentUser: () => Promise.resolve(request.user),
  appQueue: () => Promise.resolve({}),
}));
const database = freshTestDatabase();
vi.mock("@/lib/db", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/db")>();
  return { ...real, getDatabase: () => database().db };
});

const ORIGIN = "http://localhost:3000";
const NOT_FOUND = { ok: true, data: { problem: "not-found" } };
const DAY = 24 * 60 * 60 * 1000;
let counter = 0;

async function aUser(role: AccountUser["role"], name = "Sita Gurung"): Promise<AccountUser> {
  counter += 1;
  const email = `premiumer${String(counter)}@example.com`;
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

async function paying(studentId: string): Promise<void> {
  await recordPremiumPeriod(database().db, {
    studentId,
    tierRank: 1,
    startsAt: new Date(Date.now() - DAY),
    endsAt: new Date(Date.now() + 20 * DAY),
    createdBy: randomUUID(),
  });
}

let admin: AccountUser;

beforeEach(async () => {
  request.headers = new Headers({ origin: ORIGIN });
  admin = await aUser("admin", "Bikash Admin");
  request.user = admin;
});

const NOTE = "Paid in cash at the office.";

describe("an Admin changing a Student's Premium", () => {
  it("turns it on with a note, logging the outcome only", async () => {
    const student = await aUser("student", "Kabita Magar");
    const answer = await turnPremiumOnAction(
      null,
      form({ studentId: student.id, tierRank: "2", months: "1", note: NOTE }),
    );
    expect(answer).toMatchObject({ ok: true, data: { ok: true, tierName: "Max" } });
    expect((await tierAt(database().db, student.id, new Date())).rank).toBe(2);
    expect(await adminActionsAbout(database().db, "student", student.id)).toEqual([
      expect.objectContaining({ adminId: admin.id, reason: NOTE }),
    ]);
    expect(captured.text()).toContain("premium turned on");
    expect(captured.text()).not.toContain("cash");
    expect(captured.text()).not.toContain("Kabita");
  });

  it("ends it today with a reason", async () => {
    const student = await aUser("student");
    await paying(student.id);
    const reason = "The payment was refunded.";
    expect(await endPremiumAction(null, form({ studentId: student.id, reason }))).toMatchObject({
      ok: true,
      data: { ok: true },
    });
    expect((await tierAt(database().db, student.id, new Date(Date.now() + 1000))).rank).toBe(0);
    expect(captured.text()).not.toContain("refunded");
  });

  it("moves its end with a reason", async () => {
    const student = await aUser("student");
    await paying(student.id);
    const endsOn = new Date(Date.now() + 60 * DAY).toISOString().slice(0, 10);
    expect(
      await changePremiumEndAction(null, form({ studentId: student.id, endsOn, reason: "A gift" })),
    ).toMatchObject({ ok: true, data: { ok: true } });
    expect((await tierAt(database().db, student.id, new Date(Date.now() + 40 * DAY))).rank).toBe(1);
  });

  it("answers not found for a Student that does not exist, or an Admin's id", async () => {
    const values = { tierRank: "1", months: "1", note: NOTE };
    expect(await turnPremiumOnAction(null, form({ studentId: randomUUID(), ...values }))).toEqual({
      ok: true,
      data: { ok: false, reason: "not-found" },
    });
    expect(await turnPremiumOnAction(null, form({ studentId: admin.id, ...values }))).toEqual({
      ok: true,
      data: { ok: false, reason: "not-found" },
    });
    expect(await studentPeriods(database().db, admin.id)).toEqual([]);
  });
});

describe("who may change a Student's Premium", () => {
  it.each([
    ["a visitor", null],
    ["a Student", "student"],
  ] as const)("refuses %s with not found, changing nothing", async (_who, role) => {
    const student = await aUser("student");
    request.user = role === null ? null : await aUser(role);
    const on = form({ studentId: student.id, tierRank: "1", months: "1", note: NOTE });
    expect(await turnPremiumOnAction(null, on)).toEqual(NOT_FOUND);
    const reason = "A good reason";
    expect(await endPremiumAction(null, form({ studentId: student.id, reason }))).toEqual(
      NOT_FOUND,
    );
    const move = form({ studentId: student.id, endsOn: "2030-01-01", reason });
    expect(await changePremiumEndAction(null, move)).toEqual(NOT_FOUND);
    expect(await studentPeriods(database().db, student.id)).toEqual([]);
  });

  it("refuses a change from another origin", async () => {
    const student = await aUser("student");
    request.headers = new Headers({ origin: "https://evil.example" });
    const on = form({ studentId: student.id, tierRank: "1", months: "1", note: NOTE });
    expect(await turnPremiumOnAction(null, on)).toMatchObject({ ok: false });
    expect(await studentPeriods(database().db, student.id)).toEqual([]);
  });
});

describe("refused input", () => {
  const cases: readonly (readonly [string, Record<string, string>])[] = [
    ["a missing note", { tierRank: "1", months: "1" }],
    ["an over-long note", { tierRank: "1", months: "1", note: "x".repeat(501) }],
    ["a free Tier", { tierRank: "0", months: "1", note: NOTE }],
    ["a length not offered", { tierRank: "1", months: "24", note: NOTE }],
    ["an unknown field", { tierRank: "1", months: "1", note: NOTE, startsAt: "2020-01-01" }],
    ...HOSTILE_STRINGS.filter((text) => /[<>]/.test(text)).map(
      (text) => [`the note ${text}`, { tierRank: "1", months: "1", note: text }] as const,
    ),
  ];

  it.each(cases)("refuses turning Premium on with %s", async (_case, values) => {
    const student = await aUser("student");
    expect((await turnPremiumOnAction(null, form({ studentId: student.id, ...values })))?.ok).toBe(
      false,
    );
    expect(await studentPeriods(database().db, student.id)).toEqual([]);
  });

  it("refuses an end date that is not a date", async () => {
    const student = await aUser("student");
    await paying(student.id);
    const move = form({ studentId: student.id, endsOn: "'; DROP TABLE x; --", reason: "A gift" });
    expect((await changePremiumEndAction(null, move))?.ok).toBe(false);
  });
});
