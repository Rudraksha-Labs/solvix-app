import { sql } from "drizzle-orm";

import type { AccountUser } from "@/modules/accounts";
import { recordTrial } from "@/modules/premium";
import { captured } from "@tests/support/captured-logger";
import { freshTestDatabase } from "@tests/support/database";

import { studentsCsvAction } from "./actions";

// Ticket 40 (story 192): an Admin downloads the Students list as CSV, with the filters shown and
// fields a spreadsheet cannot read as formulas. Only an Admin; the log holds no name or email.

vi.mock("@/lib/logger/shared", () => import("@tests/support/captured-logger"));
const request = vi.hoisted((): { headers: Headers; user: AccountUser | null } => ({
  headers: new Headers(),
  user: null,
}));
vi.mock("next/headers", () => ({ headers: () => Promise.resolve(request.headers) }));
vi.mock("../../../_server/accounts", () => ({
  currentUser: () => Promise.resolve(request.user),
  appQueue: () => Promise.resolve({}),
}));
const database = freshTestDatabase();
vi.mock("@/lib/db", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/db")>();
  return { ...real, getDatabase: () => database().db };
});

const DAY = 24 * 60 * 60 * 1000;
let counter = 0;

async function aUser(role: AccountUser["role"], name: string): Promise<AccountUser> {
  counter += 1;
  const email = `csv${String(counter)}@example.com`;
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

type Answer = Awaited<ReturnType<typeof studentsCsvAction>>;

function csvOf(answer: Answer): string {
  if (answer?.ok !== true || "problem" in answer.data) throw new Error("no file");
  return answer.data.csv;
}

beforeAll(async () => {
  const trier = await aUser("student", "Trial Person");
  await aUser("student", '=HYPERLINK("http://evil.example")');
  await recordTrial(database().db, {
    ...{ studentId: trier.id, tierRank: 1, startsAt: new Date(Date.now() - DAY) },
    endsAt: new Date(Date.now() + 2 * DAY),
  });
});

beforeEach(async () => {
  request.headers = new Headers({ origin: "http://localhost:3000" });
  request.user = await aUser("admin", "Bikash Admin");
});

describe("the Students CSV (story 192)", () => {
  it("lists every Student with formulas made harmless, logging only the count", async () => {
    const answer = await studentsCsvAction(null, form({}));
    expect(answer).toMatchObject({
      ok: true,
      data: { ok: true, fileName: "solvix-students.csv", count: 2 },
    });
    const csv = csvOf(answer);
    expect(csv).toContain('"Name","Email","Tier","Trial"');
    expect(csv).toContain(`"'=HYPERLINK(""http://evil.example"")"`);
    expect(csv).not.toContain("Bikash");
    expect(captured.text()).toContain("students downloaded");
    expect(captured.text()).not.toContain("Trial Person");
    expect(captured.text()).not.toContain("example.com");
  });

  it("keeps to the filters shown", async () => {
    const trial = csvOf(await studentsCsvAction(null, form({ tier: "trial" })));
    expect(trial).toContain("Trial Person");
    expect(trial).toContain("Trial, 2 days left");
    expect(trial).not.toContain("HYPERLINK");
    const searched = csvOf(await studentsCsvAction(null, form({ q: "hyperlink" })));
    expect(searched).not.toContain("Trial Person");
  });

  it.each([
    ["an unknown field", { page: "2" }],
    ["an unknown Tier", { tier: "gold" }],
    ["a Consultancy that is not an id", { consultancy: "' OR 1=1 --" }],
    ["a search with markup", { q: "<script>alert(1)</script>" }],
  ])("refuses %s", async (_case, values) => {
    expect((await studentsCsvAction(null, form(values)))?.ok).toBe(false);
  });

  it.each([
    ["a visitor", null],
    ["a Student", "student"],
  ] as const)("answers %s not found", async (_who, role) => {
    request.user = role === null ? null : await aUser(role, "Someone");
    expect(await studentsCsvAction(null, form({}))).toEqual({
      ok: true,
      data: { problem: "not-found" },
    });
  });
});
