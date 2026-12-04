import { sql } from "drizzle-orm";

import { captured } from "@tests/support/captured-logger";
import { freshTestDatabase } from "@tests/support/database";
import { HOSTILE_STRINGS } from "@tests/support/hostile-input";
import type { AccountUser } from "@/modules/accounts";
import { readSetting, STARTING_SETTINGS } from "@/modules/settings";

import { saveBandTables } from "./actions";

// Ticket 23 (story 243): saving the band tables. Only an Admin, from the application's own
// origin; the value is checked on the server; the log says the section and the outcome, never
// the values.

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

async function aUser(role: AccountUser["role"]): Promise<AccountUser> {
  counter += 1;
  const email = `bands${String(counter)}@example.com`;
  const { rows } = await database().db.execute<{ id: string }>(
    sql`INSERT INTO users (name, email, role, created_at, updated_at)
        VALUES ('Bikash Admin', ${email}, ${role}, now(), now()) RETURNING id`,
  );
  return { id: rows[0]?.id ?? "", name: "Bikash Admin", email, role, confirmed: true };
}

function form(value: unknown, extra: Record<string, string> = {}): FormData {
  const data = new FormData();
  data.set("value", typeof value === "string" ? value : JSON.stringify(value));
  Object.entries(extra).forEach(([name, text]) => {
    data.set(name, text);
  });
  return data;
}

/** The starting tables with Reading's 7.0 row moved to 31 correct. */
function changed(): unknown {
  const { reading, listening } = structuredClone(STARTING_SETTINGS.bandTables);
  return {
    reading: reading.map((row) => (row.band === 7 ? { ...row, from: 31 } : row)),
    listening,
  };
}

beforeEach(async () => {
  request.headers = new Headers({ origin: ORIGIN });
  request.user = await aUser("admin");
});

describe("an Admin saving the band tables (story 243)", () => {
  it("stores them, live at once, and logs the section without the values", async () => {
    expect(await saveBandTables(null, form(changed()))).toEqual({
      ok: true,
      data: { ok: true, changes: 1 },
    });
    expect((await readSetting(database().db, "bandTables")).reading).toContainEqual({
      from: 31,
      band: 7,
    });
    expect(captured.lines()).toContainEqual(
      expect.objectContaining({ message: "settings changed", key: "bandTables", outcome: "saved" }),
    );
    expect(captured.text()).not.toContain('"from"');
  });
});

describe("who may save them", () => {
  it.each([
    ["a visitor", null],
    ["a Student", "student"],
  ] as const)("refuses %s with not found, changing nothing", async (_who, role) => {
    const before = await readSetting(database().db, "bandTables");
    request.user = role === null ? null : await aUser(role);
    expect(await saveBandTables(null, form(STARTING_SETTINGS.bandTables))).toEqual(NOT_FOUND);
    expect(await readSetting(database().db, "bandTables")).toEqual(before);
  });

  it("refuses a change from another origin", async () => {
    request.headers = new Headers({ origin: "https://evil.example" });
    expect(await saveBandTables(null, form(changed()))).toMatchObject({ ok: false });
  });
});

describe("refused input", () => {
  const { reading, listening } = STARTING_SETTINGS.bandTables;
  const cases: readonly (readonly [string, FormData])[] = [
    ["a missing table", form({ reading })],
    ["an unknown table", form({ reading, listening, speaking: reading })],
    ["an unknown field", form(STARTING_SETTINGS.bandTables, { note: "x" })],
    ["a band as text", form({ reading: [{ from: 39, band: "9.0" }], listening })],
    ["over-long text", form("x".repeat(20_001))],
    ...HOSTILE_STRINGS.map((text) => [`the text ${text}`, form(text)] as const),
  ];

  it.each(cases)("refuses %s, storing nothing", async (_case, data) => {
    const before = await readSetting(database().db, "bandTables");
    const answer = await saveBandTables(null, data);
    expect(answer?.ok === true && "ok" in answer.data ? answer.data.ok : false).toBe(false);
    expect(await readSetting(database().db, "bandTables")).toEqual(before);
  });
});
