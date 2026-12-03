import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";

import { createRateLimiter, memoryRateLimitStore } from "@/lib/rate-limit";
import { captured } from "@tests/support/captured-logger";
import { freshTestDatabase } from "@tests/support/database";
import { HOSTILE_STRINGS } from "@tests/support/hostile-input";
import type { AccountUser } from "@/modules/accounts";
import { askForLink, consultancyDetail, listConsultancies } from "@/modules/consultancies";

import {
  addConsultancyAction,
  editConsultancyAction,
  studentsCsvAction,
  switchCodeAction,
} from "./actions";

// Ticket 13: the Consultancies pages' actions (stories 193 to 198). Only an Admin may use them;
// a Student and a visitor get "not found"; input is checked on the server; the log holds no code,
// name or email; the CSV's fields cannot be read as formulas.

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
  const email = `consult${String(counter)}@example.com`;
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

function details(code: string): Record<string, string> {
  return {
    name: "Himal Education",
    contactPerson: "Ram Thapa",
    phone: "",
    email: "",
    note: "",
    partnerCode: code,
  };
}

function newCode(): string {
  counter += 1;
  return `ADMIN${String(counter).padStart(3, "0")}`;
}

async function added(code = newCode()): Promise<string> {
  const answer = await addConsultancyAction(null, form(details(code)));
  if (answer?.ok !== true || !("ok" in answer.data) || !answer.data.ok)
    throw new Error("not added");
  return "consultancy" in answer.data ? answer.data.consultancy.id : "";
}

beforeEach(async () => {
  request.headers = new Headers({ origin: ORIGIN });
  request.user = await aUser("admin");
});

describe("an Admin managing Consultancies", () => {
  it("adds one, edits it, switches its code, and logs no code or name", async () => {
    const code = newCode();
    const id = await added(code);
    const edit = { ...details(code), consultancyId: id, name: "Himal Two" };
    expect(await editConsultancyAction(null, form(edit))).toEqual({
      ok: true,
      data: { ok: true, name: "Himal Two" },
    });
    expect(await switchCodeAction(null, form({ consultancyId: id, active: "off" }))).toEqual({
      ok: true,
      data: { ok: true, active: false, partnerCode: code },
    });
    expect(await consultancyDetail(database().db, id)).toMatchObject({
      name: "Himal Two",
      codeActive: false,
    });
    const log = captured.text();
    expect(log).toContain("consultancy added");
    expect(log).not.toContain(code);
    expect(log).not.toContain("Himal");
  });

  it("downloads its Students as a CSV whose fields cannot be read as formulas", async () => {
    const code = newCode();
    const id = await added(code);
    const sneaky = await aUser("student", '=HYPERLINK("http://evil.example")');
    await askForLink(
      { db: database().db, limiter: createRateLimiter(memoryRateLimitStore()) },
      sneaky.id,
      { code },
      { address: "x" },
    );
    const answer = await studentsCsvAction(null, form({ consultancyId: id }));
    expect(answer).toMatchObject({
      ok: true,
      data: { ok: true, fileName: `${code.toLowerCase()}-students.csv`, count: 1 },
    });
    const csv = answer?.ok === true && "csv" in answer.data ? answer.data.csv : "";
    expect(csv).toContain(`"'=HYPERLINK(""http://evil.example"")"`);
    expect(csv).toContain(sneaky.email);
    expect(captured.text()).not.toContain(sneaky.email);
  });

  it("answers not found for the CSV of a Consultancy that does not exist", async () => {
    expect(await studentsCsvAction(null, form({ consultancyId: randomUUID() }))).toEqual({
      ok: true,
      data: { ok: false, reason: "not-found" },
    });
  });
});

describe("who may manage Consultancies (story 178)", () => {
  it.each([
    ["a visitor", null],
    ["a Student", "student"],
  ] as const)("refuses %s with not found, changing nothing", async (_who, role) => {
    const id = await added();
    const before = await listConsultancies(database().db);
    request.user = role === null ? null : await aUser(role);
    expect(await addConsultancyAction(null, form(details(newCode())))).toEqual(NOT_FOUND);
    const edit = { ...details(newCode()), consultancyId: id };
    expect(await editConsultancyAction(null, form(edit))).toEqual(NOT_FOUND);
    expect(await switchCodeAction(null, form({ consultancyId: id, active: "off" }))).toEqual(
      NOT_FOUND,
    );
    expect(await studentsCsvAction(null, form({ consultancyId: id }))).toEqual(NOT_FOUND);
    expect(await listConsultancies(database().db)).toEqual(before);
  });

  it("refuses every change from another origin", async () => {
    request.headers = new Headers({ origin: "https://evil.example" });
    expect(await addConsultancyAction(null, form(details(newCode())))).toMatchObject({
      ok: false,
    });
    expect(await studentsCsvAction(null, form({ consultancyId: randomUUID() }))).toMatchObject({
      ok: false,
    });
  });
});

describe("refused input", () => {
  const cases: readonly (readonly [string, Record<string, string>])[] = [
    ["a missing name", { ...details(newCode()), name: "" }],
    ["an unknown field", { ...details(newCode()), codeActive: "false" }],
    ["an over-long note", { ...details(newCode()), note: "x".repeat(1001) }],
    ["a code of the wrong shape", { ...details("AB-12") }],
    ...HOSTILE_STRINGS.filter((text) => /[<>]/.test(text)).map(
      (text) => [`the name ${text}`, { ...details(newCode()), name: text }] as const,
    ),
  ];

  it.each(cases)("refuses %s, storing nothing", async (_case, values) => {
    const before = await listConsultancies(database().db);
    const answer = await addConsultancyAction(null, form(values));
    expect(answer?.ok === true && "ok" in answer.data ? answer.data.ok : false).toBe(false);
    expect(await listConsultancies(database().db)).toEqual(before);
  });

  it("refuses a switch that is neither on nor off, and an id that is not one", async () => {
    expect(
      await switchCodeAction(null, form({ consultancyId: randomUUID(), active: "yes" })),
    ).toMatchObject({ ok: false });
    expect(await studentsCsvAction(null, form({ consultancyId: "1 OR 1=1" }))).toMatchObject({
      ok: false,
    });
  });
});
