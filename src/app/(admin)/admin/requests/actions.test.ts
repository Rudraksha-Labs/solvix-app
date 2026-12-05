import { createRateLimiter, memoryRateLimitStore } from "@/lib/rate-limit";
import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";

import { adminActionsAbout } from "@/lib/admin-actions";
import type { AccountUser } from "@/modules/accounts";
import { keepProof, sendPremiumRequest, studentRequests, tierAt } from "@/modules/premium";
import { captured } from "@tests/support/captured-logger";
import { freshTestDatabase } from "@tests/support/database";
import { fakeStorage } from "@tests/support/fake-storage";
import { HOSTILE_STRINGS } from "@tests/support/hostile-input";

import { approveRequestAction, rejectRequestAction } from "./actions";

// Ticket 38: the Premium Requests page's actions (stories 203 to 207). Only an Admin may decide
// a request; a Student and a visitor get "not found"; another origin is refused; input is
// checked on the server; the Student is emailed; the log holds no reason, name or email.

vi.mock("@/lib/logger/shared", () => import("@tests/support/captured-logger"));
const request = vi.hoisted((): { headers: Headers; user: AccountUser | null } => ({
  headers: new Headers(),
  user: null,
}));
vi.mock("next/headers", () => ({ headers: () => Promise.resolve(request.headers) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("../../../_server/accounts", () => ({
  currentUser: () => Promise.resolve(request.user),
  appQueue: () => Promise.resolve({}),
}));
const database = freshTestDatabase();
vi.mock("@/lib/db", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/db")>();
  return { ...real, getDatabase: () => database().db };
});
const mailbox = vi.hoisted((): { sent: { to: string; message: unknown }[] } => ({ sent: [] }));
vi.mock("@/modules/mail", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/modules/mail")>();
  const fake: typeof real.sendMail = (_deps, mail) => {
    mailbox.sent.push({ to: mail.to, message: mail.message });
    return Promise.resolve({ state: "queued", mailId: randomUUID() });
  };
  return { ...real, sendMail: fake };
});

const ORIGIN = "http://localhost:3000";
const NOT_FOUND = { ok: true, data: { problem: "not-found" } };
const PDF = new TextEncoder().encode(
  "%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<<>>\n%%EOF\n",
);
let counter = 0;

async function* once(bytes: Uint8Array): AsyncGenerator<Uint8Array> {
  await Promise.resolve();
  yield bytes;
}

async function aUser(role: AccountUser["role"], name = "Sita Gurung"): Promise<AccountUser> {
  counter += 1;
  const email = `requester${String(counter)}@example.com`;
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

/** A Student with a waiting request for Max. */
async function waiting(): Promise<{ student: AccountUser; requestId: string }> {
  const student = await aUser("student", "Kabita Magar");
  const db = database().db;
  const kept = await keepProof(db, fakeStorage().storage, {
    studentId: student.id,
    stream: once(PDF),
    at: new Date(),
  });
  if (!kept.ok) throw new Error("no proof");
  const sent = await sendPremiumRequest(
    {
      db,
      limiter: createRateLimiter(memoryRateLimitStore()),
      terms: () => Promise.resolve({ kind: "new", tierRank: 2, amount: 2500, tierName: "Max" }),
      adminEmails: () => Promise.resolve([]),
      sendMail: () => Promise.resolve(),
    },
    {
      studentId: student.id,
      entry: { choice: "2", proofId: kept.fileId, note: "" },
      address: "203.0.113.9",
      at: new Date(),
      correlationId: "c",
    },
  );
  if (!sent.ok) throw new Error("not sent");
  return { student, requestId: sent.requestId };
}

let admin: AccountUser;

beforeEach(async () => {
  request.headers = new Headers({ origin: ORIGIN });
  admin = await aUser("admin", "Bikash Admin");
  request.user = admin;
  mailbox.sent = [];
});

describe("an Admin deciding requests", () => {
  it("approves one with the Tier and length chosen, emails the Student, logs the outcome only", async () => {
    const { student, requestId } = await waiting();
    const answer = await approveRequestAction(
      null,
      form({ requestId, tierRank: "1", months: "3" }),
    );
    expect(answer).toMatchObject({ ok: true, data: { ok: true, kind: "new", tierName: "Plus" } });
    expect((await tierAt(database().db, student.id, new Date())).rank).toBe(1);
    expect(await adminActionsAbout(database().db, "request", requestId)).toEqual([
      expect.objectContaining({ adminId: admin.id }),
    ]);
    expect(mailbox.sent).toHaveLength(1);
    expect(mailbox.sent[0]?.to).toBe(student.email);
    expect(mailbox.sent[0]?.message).toMatchObject({ template: "premium-decided" });
    const log = captured.text();
    expect(log).toContain("premium request approved");
    expect(log).not.toContain("Kabita");
    expect(log).not.toContain(student.email);
  });

  it("approves with the Tier asked and the default length when none are sent", async () => {
    const { requestId } = await waiting();
    expect(await approveRequestAction(null, form({ requestId }))).toMatchObject({
      ok: true,
      data: { ok: true, tierName: "Max" },
    });
  });

  it("rejects one with a reason that never reaches the log", async () => {
    const { student, requestId } = await waiting();
    const reason = "The screenshot shows a different amount.";
    expect(await rejectRequestAction(null, form({ requestId, reason }))).toEqual({
      ok: true,
      data: { ok: true, tierName: "Max" },
    });
    expect((await studentRequests(database().db, student.id))[0]).toMatchObject({
      state: "rejected",
      reason,
    });
    expect(captured.text()).toContain("premium request rejected");
    expect(captured.text()).not.toContain("screenshot");
  });

  it("answers decided for a request decided already, and not found for an unknown one", async () => {
    const { requestId } = await waiting();
    await approveRequestAction(null, form({ requestId }));
    expect(await approveRequestAction(null, form({ requestId }))).toEqual({
      ok: true,
      data: { ok: false, reason: "decided" },
    });
    expect(await approveRequestAction(null, form({ requestId: randomUUID() }))).toEqual({
      ok: true,
      data: { ok: false, reason: "not-found" },
    });
  });
});

describe("who may decide requests (story 178)", () => {
  it.each([
    ["a visitor", null],
    ["a Student", "student"],
  ] as const)("refuses %s with not found, deciding nothing", async (_who, role) => {
    const { student, requestId } = await waiting();
    request.user = role === null ? null : await aUser(role);
    expect(await approveRequestAction(null, form({ requestId }))).toEqual(NOT_FOUND);
    expect(await rejectRequestAction(null, form({ requestId, reason: "Not paid" }))).toEqual(
      NOT_FOUND,
    );
    expect((await studentRequests(database().db, student.id))[0]?.state).toBe("waiting");
  });

  it("refuses a decision from another origin", async () => {
    const { student, requestId } = await waiting();
    request.headers = new Headers({ origin: "https://evil.example" });
    expect(await approveRequestAction(null, form({ requestId }))).toMatchObject({ ok: false });
    expect(await rejectRequestAction(null, form({ requestId, reason: "Not paid" }))).toMatchObject({
      ok: false,
    });
    expect((await studentRequests(database().db, student.id))[0]?.state).toBe("waiting");
  });
});

describe("refused input", () => {
  const rejections: readonly (readonly [string, Record<string, string>])[] = [
    ["a missing reason", {}],
    ["a short reason", { reason: "no" }],
    ["an over-long reason", { reason: "x".repeat(501) }],
    ["an unknown field", { reason: "Not paid at all", tierRank: "2" }],
    ...HOSTILE_STRINGS.filter((text) => /[<>]/.test(text)).map(
      (text) => [`the reason ${text}`, { reason: text }] as const,
    ),
  ];

  it.each(rejections)("refuses %s, deciding nothing", async (_case, values) => {
    const { student, requestId } = await waiting();
    expect((await rejectRequestAction(null, form({ requestId, ...values })))?.ok).toBe(false);
    expect((await studentRequests(database().db, student.id))[0]?.state).toBe("waiting");
  });

  const approvals: readonly (readonly [string, Record<string, string>])[] = [
    ["an id that is not one", { requestId: "1 OR 1=1" }],
    ["a free Tier", { tierRank: "0" }],
    ["a Tier by name", { tierRank: "Max" }],
    ["a length Settings does not offer", { months: "5" }],
    ["an unknown field", { endsAt: "2030-01-01" }],
  ];

  it.each(approvals)("refuses an approval with %s", async (_case, values) => {
    const { student, requestId } = await waiting();
    expect((await approveRequestAction(null, form({ requestId, ...values })))?.ok).toBe(false);
    expect((await studentRequests(database().db, student.id))[0]?.state).toBe("waiting");
  });
});
