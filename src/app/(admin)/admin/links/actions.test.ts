import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";

import { adminActionsAbout } from "@/lib/admin-actions";
import { createRateLimiter, memoryRateLimitStore } from "@/lib/rate-limit";
import type { AccountUser } from "@/modules/accounts";
import { addConsultancy, askForLink, studentLink, waitingLinks } from "@/modules/consultancies";
import { captured } from "@tests/support/captured-logger";
import { freshTestDatabase } from "@tests/support/database";
import { HOSTILE_STRINGS } from "@tests/support/hostile-input";

import { approveLinkAction, rejectLinkAction } from "./actions";

// Ticket 15: the Consultancy links page's actions (stories 199 to 202). Only an Admin may decide
// a link; a Student and a visitor get "not found"; input is checked on the server; the log holds
// no reason, name or email.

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
const database = freshTestDatabase();
vi.mock("@/lib/db", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/db")>();
  return { ...real, getDatabase: () => database().db };
});

const ORIGIN = "http://localhost:3000";
const NOT_FOUND = { ok: true, data: { problem: "not-found" } };
let counter = 0;

async function aUser(role: AccountUser["role"], name = "Sita Gurung"): Promise<AccountUser> {
  counter += 1;
  const email = `linker${String(counter)}@example.com`;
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

/** A Student waiting for approval: their id and their link's id. */
async function waiting(): Promise<{ studentId: string; linkId: string }> {
  counter += 1;
  const partnerCode = `WAIT${String(counter).padStart(4, "0")}`;
  const added = await addConsultancy(database().db, randomUUID(), {
    name: "Himal Education",
    contactPerson: "Ram Thapa",
    phone: "",
    email: "",
    note: "",
    partnerCode,
  });
  if (!added.ok) throw new Error("not added");
  const student = await aUser("student", "Kabita Magar");
  const deps = { db: database().db, limiter: createRateLimiter(memoryRateLimitStore()) };
  await askForLink(deps, student.id, { code: partnerCode }, { address: "x" });
  const link = (await waitingLinks(database().db)).find((item) => item.studentId === student.id);
  return { studentId: student.id, linkId: link?.linkId ?? "" };
}

let admin: AccountUser;

beforeEach(async () => {
  request.headers = new Headers({ origin: ORIGIN });
  admin = await aUser("admin", "Bikash Admin");
  request.user = admin;
});

describe("an Admin deciding links", () => {
  it("approves one, starting the Trial, and logs the outcome only", async () => {
    const { studentId, linkId } = await waiting();
    const answer = await approveLinkAction(null, form({ linkId }));
    expect(answer).toMatchObject({
      ok: true,
      data: { ok: true, consultancy: "Himal Education", trial: { tierName: "Plus", days: 3 } },
    });
    expect(await studentLink(database().db, studentId)).toMatchObject({ state: "approved" });
    expect(await adminActionsAbout(database().db, "link", linkId)).toEqual([
      expect.objectContaining({ adminId: admin.id }),
    ]);
    const log = captured.text();
    expect(log).toContain("consultancy link approved");
    expect(log).not.toContain("Himal");
    expect(log).not.toContain("Kabita");
  });

  it("rejects one with a reason that never reaches the log", async () => {
    const { studentId, linkId } = await waiting();
    const reason = "The Consultancy did not recognise you.";
    expect(await rejectLinkAction(null, form({ linkId, reason }))).toEqual({
      ok: true,
      data: { ok: true, consultancy: "Himal Education" },
    });
    expect(await studentLink(database().db, studentId)).toMatchObject({
      state: "rejected",
      reason,
    });
    expect(captured.text()).toContain("consultancy link rejected");
    expect(captured.text()).not.toContain("recognise");
  });

  it("answers decided for a link decided already, and not found for an unknown one", async () => {
    const { linkId } = await waiting();
    await approveLinkAction(null, form({ linkId }));
    expect(await approveLinkAction(null, form({ linkId }))).toEqual({
      ok: true,
      data: { ok: false, reason: "decided" },
    });
    expect(await approveLinkAction(null, form({ linkId: randomUUID() }))).toEqual({
      ok: true,
      data: { ok: false, reason: "not-found" },
    });
  });
});

describe("who may decide links (story 178)", () => {
  it.each([
    ["a visitor", null],
    ["a Student", "student"],
  ] as const)("refuses %s with not found, deciding nothing", async (_who, role) => {
    const { studentId, linkId } = await waiting();
    request.user = role === null ? null : await aUser(role);
    expect(await approveLinkAction(null, form({ linkId }))).toEqual(NOT_FOUND);
    expect(await rejectLinkAction(null, form({ linkId, reason: "Not known here" }))).toEqual(
      NOT_FOUND,
    );
    expect(await studentLink(database().db, studentId)).toMatchObject({ state: "waiting" });
  });

  it("refuses a decision from another origin", async () => {
    const { studentId, linkId } = await waiting();
    request.headers = new Headers({ origin: "https://evil.example" });
    expect(await approveLinkAction(null, form({ linkId }))).toMatchObject({ ok: false });
    expect(await rejectLinkAction(null, form({ linkId, reason: "Not known" }))).toMatchObject({
      ok: false,
    });
    expect(await studentLink(database().db, studentId)).toMatchObject({ state: "waiting" });
  });
});

describe("refused input", () => {
  const cases: readonly (readonly [string, Record<string, string>])[] = [
    ["a missing reason", {}],
    ["a short reason", { reason: "no" }],
    ["an over-long reason", { reason: "x".repeat(501) }],
    ["an unknown field", { reason: "Not known to them", trial: "none" }],
    ...HOSTILE_STRINGS.filter((text) => /[<>]/.test(text)).map(
      (text) => [`the reason ${text}`, { reason: text }] as const,
    ),
  ];

  it.each(cases)("refuses %s, deciding nothing", async (_case, values) => {
    const { studentId, linkId } = await waiting();
    const answer = await rejectLinkAction(null, form({ linkId, ...values }));
    expect(answer?.ok).toBe(false);
    expect(await studentLink(database().db, studentId)).toMatchObject({ state: "waiting" });
  });

  it("refuses an id that is not one, and an unknown field on approval", async () => {
    const { linkId } = await waiting();
    expect(await approveLinkAction(null, form({ linkId: "1 OR 1=1" }))).toMatchObject({
      ok: false,
    });
    expect(await approveLinkAction(null, form({ linkId, days: "30" }))).toMatchObject({
      ok: false,
    });
  });
});
