import { randomBytes } from "node:crypto";

import { sql } from "drizzle-orm";

import { captured } from "@tests/support/captured-logger";
import { freshTestDatabase } from "@tests/support/database";
import { fakeAiProvider, type FakeAiProvider } from "@tests/support/fake-ai-provider";
import { HOSTILE_STRINGS } from "@tests/support/hostile-input";
import { sealSecret } from "@/lib/security";
import type { AccountUser } from "@/modules/accounts";
import { readSetting, settingsHistory } from "@/modules/settings";

import { saveAiProvider, testAiConnection } from "./actions";

// Ticket 30 (stories 244 to 246): saving the AI Provider and "Test the connection". Only an
// Admin, from the application's own origin; the draft is checked on the server; the key is
// sealed, never answered back, never logged, never in the history. No real provider is called.

vi.mock("@/lib/logger/shared", () => import("@tests/support/captured-logger"));
const request = vi.hoisted((): { headers: Headers; user: AccountUser | null } => ({
  headers: new Headers(),
  user: null,
}));
const provider = vi.hoisted((): { fake: FakeAiProvider | null; key: Buffer | null } => ({
  fake: null,
  key: null,
}));
vi.mock("next/headers", () => ({ headers: () => Promise.resolve(request.headers) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("../../../_server/accounts", () => ({
  currentUser: () => Promise.resolve(request.user),
}));
vi.mock("../../../_server/ai-provider", () => ({
  providerDeps: () => ({
    connect: provider.fake?.connect,
    sealingKey: provider.key,
    now: () => 0,
  }),
  keySealer: () => {
    const key = provider.key;
    return key === null ? null : (plain: string) => sealSecret(plain, key);
  },
}));
const database = freshTestDatabase();
vi.mock("@/lib/db", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/db")>();
  return { ...real, getDatabase: () => database().db };
});

const ORIGIN = "http://localhost:3000";
const NOT_FOUND = { ok: true, data: { problem: "not-found" } };
const KEY = "sk-test-0123456789abcdefWXYZ";
const DRAFT = {
  provider: "openai",
  model: "gpt-4o-2024-08-06",
  callsPerMinute: "30",
  newKey: KEY,
};
let counter = 0;

async function aUser(role: AccountUser["role"]): Promise<AccountUser> {
  counter += 1;
  const email = `ai${String(counter)}@example.com`;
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

beforeEach(async () => {
  await database().db.execute(sql`DELETE FROM settings WHERE key = 'aiProvider'`);
  request.headers = new Headers({ origin: ORIGIN });
  request.user = await aUser("admin");
  provider.fake = fakeAiProvider();
  provider.key = randomBytes(32);
});

describe("an Admin saving the AI Provider (stories 244 and 246)", () => {
  it("stores it with the key sealed, live at once, and answers nothing of the key", async () => {
    const answer = await saveAiProvider(null, form(DRAFT));
    expect(answer).toEqual({ ok: true, data: { ok: true, changes: 4 } });
    const stored = await readSetting(database().db, "aiProvider");
    expect(stored).toMatchObject({
      provider: "openai",
      callsPerMinute: 30,
      key: { ending: "WXYZ" },
    });
    expect(JSON.stringify(stored)).not.toContain(KEY);
  });

  it("logs the section and the outcome, never the key", async () => {
    await saveAiProvider(null, form(DRAFT));
    expect(captured.lines()).toContainEqual(
      expect.objectContaining({ message: "settings changed", key: "aiProvider", outcome: "saved" }),
    );
    expect(captured.text()).not.toContain(KEY);
    expect(captured.text()).not.toContain("WXYZ");
    expect(JSON.stringify(await settingsHistory(database().db))).not.toContain(KEY);
  });

  it("refuses an alias at the boundary, storing nothing (the page says why first)", async () => {
    const answer = await saveAiProvider(null, form({ ...DRAFT, model: "gpt-4o" }));
    expect(answer).toMatchObject({ ok: false });
    expect(await readSetting(database().db, "aiProvider")).toBeNull();
  });

  it("needs a key the first time, saying so under the field", async () => {
    const answer = await saveAiProvider(null, form({ ...DRAFT, newKey: "" }));
    expect(answer).toEqual({
      ok: true,
      data: { ok: false, problems: { newKey: "Paste the API key for this provider." } },
    });
  });

  it("refuses to store a key when the server has no sealing key", async () => {
    provider.key = null;
    const answer = await saveAiProvider(null, form(DRAFT));
    expect(answer).toEqual({
      ok: true,
      data: {
        ok: false,
        problems: {
          newKey:
            "This server cannot store a key yet: its sealing key (SETTINGS_ENCRYPTION_KEY) is not set. Add it to the deploy values.",
        },
      },
    });
    expect(await readSetting(database().db, "aiProvider")).toBeNull();
  });
});

describe("Test the connection (story 245)", () => {
  it("sends the tiny request and says it worked, changing nothing", async () => {
    expect(await testAiConnection(null, form(DRAFT))).toEqual({
      ok: true,
      data: { ok: true, words: "Connected. gpt-4o-2024-08-06 answered in 0.0 s.", problem: null },
    });
    expect(provider.fake?.calls()).toHaveLength(1);
    expect(await readSetting(database().db, "aiProvider")).toBeNull();
  });

  it("says the provider's error in plain words and logs only its kind", async () => {
    provider.fake?.failNext({
      kind: "status",
      status: 401,
      message: `Incorrect API key provided: ${KEY}`,
    });
    const answer = await testAiConnection(null, form(DRAFT));
    expect(answer).toEqual({
      ok: true,
      data: {
        ok: false,
        words: "The provider refused the key. Check it, or replace it.",
        problem: "key",
      },
    });
    expect(captured.lines()).toContainEqual(
      expect.objectContaining({
        message: "ai provider connection tested",
        provider: "openai",
        outcome: "failed",
        problem: "key",
      }),
    );
    expect(captured.text()).not.toContain(KEY);
  });
});

describe("who may use them", () => {
  it.each([
    ["a visitor", null],
    ["a Student", "student"],
  ] as const)("refuses %s with not found, changing and asking nothing", async (_who, role) => {
    request.user = role === null ? null : await aUser(role);
    expect(await saveAiProvider(null, form(DRAFT))).toEqual(NOT_FOUND);
    expect(await testAiConnection(null, form(DRAFT))).toEqual(NOT_FOUND);
    expect(await readSetting(database().db, "aiProvider")).toBeNull();
    expect(provider.fake?.calls()).toHaveLength(0);
  });

  it("refuses a change or a test from another origin", async () => {
    request.headers = new Headers({ origin: "https://evil.example" });
    expect(await saveAiProvider(null, form(DRAFT))).toMatchObject({ ok: false });
    expect(await testAiConnection(null, form(DRAFT))).toMatchObject({ ok: false });
    expect(provider.fake?.calls()).toHaveLength(0);
  });
});

describe("refused input", () => {
  const cases: readonly (readonly [string, FormData])[] = [
    ["a missing field", form({ provider: "openai", model: "gpt-4o-2024-08-06", newKey: KEY })],
    ["an unknown field", form({ ...DRAFT, key: { sealed: "v1.a.b.c", ending: "abcd" } })],
    ["an unknown form field", form(DRAFT, { note: "x" })],
    ["calls a minute as words", form({ ...DRAFT, callsPerMinute: "many" })],
    ["an unknown provider", form({ ...DRAFT, provider: "mistral" })],
    ["an over-long key", form({ ...DRAFT, newKey: "k".repeat(301) })],
    ["over-long text", form("x".repeat(20_001))],
    ...HOSTILE_STRINGS.map(
      (text) => [`the model ${text}`, form({ ...DRAFT, model: text })] as const,
    ),
    ...HOSTILE_STRINGS.map((text) => [`the text ${text}`, form(text)] as const),
  ];

  it.each(cases)("refuses %s, storing and asking nothing", async (_case, data) => {
    const answer = await saveAiProvider(null, data);
    expect(answer?.ok === true && "ok" in answer.data ? answer.data.ok : false).toBe(false);
    const tested = await testAiConnection(null, data);
    expect(tested?.ok === true && "ok" in tested.data ? tested.data.ok : false).toBe(false);
    expect(await readSetting(database().db, "aiProvider")).toBeNull();
    expect(provider.fake?.calls()).toHaveLength(0);
  });
});
