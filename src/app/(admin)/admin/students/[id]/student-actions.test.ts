import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";

import { adminActionsAbout } from "@/lib/admin-actions";
import { createRateLimiter, memoryRateLimitStore } from "@/lib/rate-limit";
import type { AccountUser } from "@/modules/accounts";
import { studentAccount } from "@/modules/accounts";
import { addConsultancy, approveLink, askForLink, waitingLinks } from "@/modules/consultancies";
import { monthlyAllowance } from "@/modules/entitlements";
import { recordPremiumPeriod, recordTrial, studentTrial, tierAt } from "@/modules/premium";
import { changeSetting, STARTING_SETTINGS } from "@/modules/settings";
import { captured } from "@tests/support/captured-logger";
import { freshTestDatabase } from "@tests/support/database";
import { HOSTILE_STRINGS } from "@tests/support/hostile-input";

import {
  deactivateStudentAction,
  endTrialAction,
  extraMocksAction,
  reactivateStudentAction,
  startTrialAction,
} from "./actions";

// Ticket 40 (stories 187 to 189 and 191): an Admin ends a Trial early or starts one by hand, gives
// extra mocks, and deactivates or reactivates a Student's account, each recorded. Only an Admin
// may; a Student and a visitor get "not found"; another origin is refused; an unknown Student is
// "not found"; refused input changes nothing; the log holds no reason or name.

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
const GONE = { ok: true, data: { ok: false, reason: "not-found" } };
const DAY = 24 * 60 * 60 * 1000;
const REASON = "Shared the account with a friend";
let counter = 0;

async function aUser(role: AccountUser["role"], name = "Sita Gurung"): Promise<AccountUser> {
  counter += 1;
  const email = `student-act${String(counter)}@example.com`;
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

/** A Student linked to a Consultancy by an approved link, without a Trial (paying when approved). */
async function linked(adminId: string, name = "Kabita Magar"): Promise<AccountUser> {
  const student = await aUser("student", name);
  counter += 1;
  const code = `ACTS${String(counter).padStart(4, "0")}`;
  const added = await addConsultancy(database().db, adminId, {
    ...{ name: "Himal Education", contactPerson: "Ram", phone: "", email: "", note: "" },
    partnerCode: code,
  });
  if (!added.ok) throw new Error("not added");
  const limiter = createRateLimiter(memoryRateLimitStore());
  await askForLink({ db: database().db, limiter }, student.id, { code }, { address: "1.2.3.4" });
  const link = (await waitingLinks(database().db)).find((item) => item.studentId === student.id);
  if (link === undefined) throw new Error("no link");
  await recordPremiumPeriod(database().db, {
    ...{ studentId: student.id, tierRank: 1, startsAt: new Date(Date.now() - 4 * DAY) },
    ...{ endsAt: new Date(Date.now() - DAY), createdBy: adminId },
  });
  await approveLink(database().db, {
    linkId: link.linkId,
    adminId,
    at: new Date(Date.now() - 3 * DAY),
  });
  return student;
}

let admin: AccountUser;

beforeEach(async () => {
  request.headers = new Headers({ origin: ORIGIN });
  admin = await aUser("admin", "Bikash Admin");
  request.user = admin;
});

describe("ending and starting a Trial (story 187)", () => {
  it("ends a running Trial with a reason, logging the outcome only", async () => {
    const student = await aUser("student", "Kabita Magar");
    await recordTrial(database().db, {
      ...{ studentId: student.id, tierRank: 1, startsAt: new Date(Date.now() - DAY) },
      endsAt: new Date(Date.now() + 2 * DAY),
    });
    const answer = await endTrialAction(null, form({ studentId: student.id, reason: REASON }));
    expect(answer).toEqual({ ok: true, data: { ok: true, freeTier: "Basic" } });
    expect((await tierAt(database().db, student.id, new Date(Date.now() + 1000))).rank).toBe(0);
    expect(captured.text()).toContain("trial ended early");
    expect(captured.text()).not.toContain("friend");
    expect(captured.text()).not.toContain("Kabita");
  });

  it("starts one by hand with the Trial's Tier and days from Settings", async () => {
    await changeSetting(database().db, {
      key: "trial",
      value: { tierRank: 2, days: 5 },
      admin: { id: admin.id, name: "Bikash Admin" },
    });
    const student = await linked(admin.id);
    const answer = await startTrialAction(null, form({ studentId: student.id, reason: REASON }));
    expect(answer).toMatchObject({ ok: true, data: { ok: true, tierName: "Max" } });
    expect(await studentTrial(database().db, student.id, new Date())).toMatchObject({
      tierRank: 2,
      days: 5,
      state: "running",
    });
    await changeSetting(database().db, {
      key: "trial",
      value: STARTING_SETTINGS.trial,
      admin: { id: admin.id, name: "Bikash Admin" },
    });
  });

  it("refuses a Trial for a Student not linked, deactivated, or who has had one", async () => {
    const lone = await aUser("student");
    expect(await startTrialAction(null, form({ studentId: lone.id, reason: REASON }))).toEqual({
      ok: true,
      data: { ok: false, reason: "not-linked" },
    });
    const off = await linked(admin.id);
    await deactivateStudentAction(null, form({ studentId: off.id, reason: REASON }));
    expect(await startTrialAction(null, form({ studentId: off.id, reason: REASON }))).toEqual({
      ok: true,
      data: { ok: false, reason: "inactive" },
    });
    const had = await linked(admin.id);
    await startTrialAction(null, form({ studentId: had.id, reason: REASON }));
    expect(await startTrialAction(null, form({ studentId: had.id, reason: REASON }))).toEqual({
      ok: true,
      data: { ok: false, reason: "had" },
    });
  });
});

describe("giving extra mocks (story 188)", () => {
  it("adds them to this month with the reason recorded", async () => {
    const student = await aUser("student");
    const values = { studentId: student.id, kind: "module", amount: "2", reason: "Broken Test" };
    expect(await extraMocksAction(null, form(values))).toEqual({
      ok: true,
      data: { ok: true, amount: 2, kind: "module" },
    });
    const allowance = await monthlyAllowance(database().db, student.id);
    expect(allowance.kinds[1]).toMatchObject({ total: 2, extra: 2 });
    expect(await adminActionsAbout(database().db, "student", student.id)).toEqual([
      expect.objectContaining({ adminId: admin.id, reason: "Broken Test" }),
    ]);
    expect(captured.text()).not.toContain("Broken Test");
  });

  const refused: readonly (readonly [string, Record<string, string>])[] = [
    ["nought", { amount: "0" }],
    ["a fraction", { amount: "1.5" }],
    ["an unknown kind", { kind: "speaking" }],
    ["no reason", { reason: "" }],
    ["an unknown field", { month: "2026-01" }],
    ...HOSTILE_STRINGS.filter((text) => /[<>]/.test(text)).map(
      (reason) => [`the reason ${reason}`, { reason }] as const,
    ),
  ];

  it.each(refused)("refuses %s, giving nothing", async (_case, change) => {
    const student = await aUser("student");
    const values = { studentId: student.id, kind: "module", amount: "2", reason: "Broken Test" };
    expect((await extraMocksAction(null, form({ ...values, ...change })))?.ok).toBe(false);
    expect((await monthlyAllowance(database().db, student.id)).kinds[1]?.extra).toBe(0);
  });
});

describe("deactivating and reactivating an account (story 189)", () => {
  it("deactivates with a reason and reactivates, each recorded", async () => {
    const student = await aUser("student", "Kabita Magar");
    expect(
      await deactivateStudentAction(null, form({ studentId: student.id, reason: REASON })),
    ).toEqual({ ok: true, data: { ok: true, name: "Kabita Magar" } });
    expect(await studentAccount(database().db, student.id)).toMatchObject({ active: false });
    expect(await reactivateStudentAction(null, form({ studentId: student.id }))).toMatchObject({
      ok: true,
      data: { ok: true },
    });
    expect(await studentAccount(database().db, student.id)).toMatchObject({ active: true });
    expect((await adminActionsAbout(database().db, "student", student.id)).length).toBe(2);
    expect(captured.text()).not.toContain("friend");
    expect(captured.text()).not.toContain("Kabita");
  });

  it("refuses a deactivation without a reason", async () => {
    const student = await aUser("student");
    expect((await deactivateStudentAction(null, form({ studentId: student.id })))?.ok).toBe(false);
    expect(await studentAccount(database().db, student.id)).toMatchObject({ active: true });
  });
});

describe("who may change a Student", () => {
  it("answers not found for a Student that does not exist, or an Admin's id", async () => {
    for (const studentId of [randomUUID(), admin.id]) {
      const values = { studentId, reason: REASON };
      expect(await endTrialAction(null, form(values))).toEqual(GONE);
      expect(await startTrialAction(null, form(values))).toEqual(GONE);
      expect(await deactivateStudentAction(null, form(values))).toEqual(GONE);
      expect(await reactivateStudentAction(null, form({ studentId }))).toEqual(GONE);
      const extra = { studentId, kind: "module", amount: "1", reason: "x" };
      expect(await extraMocksAction(null, form(extra))).toEqual(GONE);
    }
  });

  it.each([
    ["a visitor", null],
    ["a Student", "student"],
  ] as const)("refuses %s with not found, changing nothing", async (_who, role) => {
    const student = await aUser("student");
    request.user = role === null ? null : await aUser(role);
    const values = form({ studentId: student.id, reason: REASON });
    expect(await endTrialAction(null, values)).toEqual(NOT_FOUND);
    expect(await startTrialAction(null, values)).toEqual(NOT_FOUND);
    expect(await deactivateStudentAction(null, values)).toEqual(NOT_FOUND);
    expect(await reactivateStudentAction(null, form({ studentId: student.id }))).toEqual(NOT_FOUND);
    const extra = { studentId: student.id, kind: "module", amount: "1", reason: "x" };
    expect(await extraMocksAction(null, form(extra))).toEqual(NOT_FOUND);
    expect(await studentAccount(database().db, student.id)).toMatchObject({ active: true });
  });

  it("refuses a change from another origin", async () => {
    const student = await aUser("student");
    request.headers = new Headers({ origin: "https://evil.example" });
    const values = form({ studentId: student.id, reason: REASON });
    expect((await deactivateStudentAction(null, values))?.ok).toBe(false);
    expect(await studentAccount(database().db, student.id)).toMatchObject({ active: true });
  });
});
