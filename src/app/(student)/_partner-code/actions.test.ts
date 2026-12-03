import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";

import { createRateLimiter, memoryRateLimitStore } from "@/lib/rate-limit";
import { captured } from "@tests/support/captured-logger";
import { freshTestDatabase } from "@tests/support/database";
import { HOSTILE_STRINGS } from "@tests/support/hostile-input";
import { partnerCodeAskDue, type AccountUser } from "@/modules/accounts";
import { addConsultancy, studentLink } from "@/modules/consultancies";

import { partnerCodeAskShown, sendMyPartnerCode } from "./actions";

// Ticket 13: the Partner Code's actions (stories 3 and 4). Each is a Student action for the
// Student's own account (no id is sent); a visitor and an Admin are refused; the code typed never
// reaches the log.

vi.mock("@/lib/logger/shared", () => import("@tests/support/captured-logger"));
const request = vi.hoisted((): { headers: Headers; user: AccountUser | null } => ({
  headers: new Headers(),
  user: null,
}));
vi.mock("next/headers", () => ({ headers: () => Promise.resolve(request.headers) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("../../_server/accounts", () => ({
  currentUser: () => Promise.resolve(request.user),
}));
const database = freshTestDatabase();
vi.mock("@/lib/db", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/db")>();
  return { ...real, getDatabase: () => database().db };
});
vi.mock("../../_server/consultancies", async (importOriginal) => {
  const real = await importOriginal<typeof import("../../_server/consultancies")>();
  const limiter = createRateLimiter(memoryRateLimitStore());
  return { ...real, partnerCodeDeps: () => ({ db: database().db, limiter }) };
});

const ORIGIN = "http://localhost:3000";
const CODE = "ACTIONS26";
let counter = 0;

async function aUser(role: AccountUser["role"] = "student"): Promise<AccountUser> {
  counter += 1;
  const email = `partner${String(counter)}@example.com`;
  const { rows } = await database().db.execute<{ id: string }>(
    sql`INSERT INTO users (name, email, role, created_at, updated_at)
        VALUES ('Sita Gurung', ${email}, ${role}, now(), now()) RETURNING id`,
  );
  return { id: rows[0]?.id ?? "", name: "Sita Gurung", email, role, confirmed: true };
}

beforeAll(async () => {
  await addConsultancy(database().db, randomUUID(), {
    name: "Himal Education",
    contactPerson: "Ram Thapa",
    phone: "",
    email: "",
    note: "",
    partnerCode: CODE,
  });
});

beforeEach(async () => {
  request.headers = new Headers({ origin: ORIGIN, "cf-connecting-ip": "203.0.113.20" });
  request.user = await aUser();
});

const me = (): string => request.user?.id ?? "";

describe("entering a Partner Code (story 4)", () => {
  it("leaves the Student's link waiting and names the Consultancy", async () => {
    expect(await sendMyPartnerCode({ code: CODE.toLowerCase() })).toEqual({
      ok: true,
      data: { ok: true, consultancy: "Himal Education" },
    });
    expect(await studentLink(database().db, me())).toMatchObject({ state: "waiting" });
    expect(captured.text()).toContain("partner code entered");
    expect(captured.text()).not.toContain(CODE);
  });

  it("answers an unknown code, and logs no code", async () => {
    expect(await sendMyPartnerCode({ code: "SECRET99" })).toEqual({
      ok: true,
      data: { ok: false, reason: "unknown" },
    });
    expect(captured.text()).not.toContain("SECRET99");
  });

  it.each([
    ["a code of the wrong type", { code: 26 }],
    ["no code", {}],
    ["an over-long code", { code: "A".repeat(41) }],
    ["another Student's id sent along", { code: CODE, studentId: randomUUID() }],
  ])("refuses %s, linking no one", async (_case, input) => {
    expect(await sendMyPartnerCode(input)).toMatchObject({ ok: false });
    expect(await studentLink(database().db, me())).toBeNull();
  });

  it.each(HOSTILE_STRINGS)("refuses %s or answers it as unknown, linking no one", async (code) => {
    const answer = await sendMyPartnerCode({ code });
    expect(answer.ok ? answer.data : { ok: false, reason: "unknown" }).toEqual({
      ok: false,
      reason: "unknown",
    });
    expect(await studentLink(database().db, me())).toBeNull();
  });
});

describe("the pop-up shown once (story 3)", () => {
  it("is recorded on the Student's account", async () => {
    expect(await partnerCodeAskDue(database().db, me())).toBe(true);
    expect(await partnerCodeAskShown({})).toEqual({ ok: true, data: { ok: true } });
    expect(await partnerCodeAskDue(database().db, me())).toBe(false);
  });

  it("refuses anything sent along", async () => {
    expect(await partnerCodeAskShown({ studentId: randomUUID() })).toMatchObject({ ok: false });
    expect(await partnerCodeAskDue(database().db, me())).toBe(true);
  });
});

describe("who may enter a code", () => {
  it.each([
    ["a visitor", null],
    ["an Admin", "admin"],
  ] as const)("refuses %s, changing nothing", async (_who, role) => {
    request.user = role === null ? null : await aUser(role);
    const refused = { ok: true, data: { ok: false, reason: "not-found" } };
    expect(await sendMyPartnerCode({ code: CODE })).toEqual(refused);
    expect(await partnerCodeAskShown({})).toEqual(refused);
  });

  it("refuses both from another origin", async () => {
    request.headers = new Headers({ origin: "https://evil.example" });
    expect(await sendMyPartnerCode({ code: CODE })).toMatchObject({ ok: false });
    expect(await partnerCodeAskShown({})).toMatchObject({ ok: false });
    expect(await studentLink(database().db, me())).toBeNull();
    expect(await partnerCodeAskDue(database().db, me())).toBe(true);
  });
});
