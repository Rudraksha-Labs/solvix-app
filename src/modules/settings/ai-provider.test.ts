import { randomBytes, randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";

import { openSecret, sealSecret } from "@/lib/security";
import { freshTestDatabase } from "@tests/support/database";

import {
  changeAiProvider,
  readSetting,
  seedSettings,
  settingsHistory,
  STARTING_SETTINGS,
  type SettingChangeResult,
} from "./index";

// Ticket 30 (stories 244 to 246; ADR 0006): the AI Provider is a Setting. Its key is sealed
// before it is stored, only its last four characters are kept in plain, and the history never
// holds the key.

const database = freshTestDatabase();
const admin = { id: randomUUID(), name: "Bikash Admin" };
const at = new Date("2026-12-04T09:00:00Z");
const SEALING_KEY = randomBytes(32);
const seal = (plain: string): string => sealSecret(plain, SEALING_KEY);
const KEY = "sk-test-0123456789abcdefWXYZ";
const DRAFT = {
  provider: "openai",
  model: "gpt-4o-2024-08-06",
  callsPerMinute: "30",
  newKey: KEY,
};

function refusedWith(result: SettingChangeResult): Record<string, string> {
  if (result.ok) throw new Error("expected a refusal");
  return result.problems;
}

// Each test starts with the AI Provider not set and no history.
beforeEach(async () => {
  await database().db.execute(sql`DELETE FROM settings WHERE key = 'aiProvider'`);
  await database().db.execute(sql`DELETE FROM setting_changes`);
});

async function saved(draft: Record<string, unknown> = DRAFT): Promise<SettingChangeResult> {
  return changeAiProvider(database().db, { draft, admin, at, seal });
}

describe("the AI Provider Setting (story 244)", () => {
  it("is not set to start with (TRD 5.3)", async () => {
    expect(STARTING_SETTINGS.aiProvider).toBeNull();
    expect(await seedSettings(database().db)).toContain("aiProvider");
    expect(await readSetting(database().db, "aiProvider")).toBeNull();
  });

  it("stores the provider, the pinned model and calls a minute, live at once", async () => {
    expect(await saved()).toEqual({ ok: true, changes: 4 });
    expect(await readSetting(database().db, "aiProvider")).toMatchObject({
      provider: "openai",
      model: "gpt-4o-2024-08-06",
      callsPerMinute: 30,
      key: { ending: "WXYZ" },
    });
  });

  it("refuses an alias, saying why, and stores nothing", async () => {
    const problems = refusedWith(await saved({ ...DRAFT, model: "gpt-4o" }));
    expect(problems["model"]).toMatch(/^That name can point to a newer model later/);
    expect(await readSetting(database().db, "aiProvider")).toBeNull();
  });

  it("refuses unknown fields and a key given another way", async () => {
    expect((await saved({ ...DRAFT, key: { sealed: "v1.a.b.c", ending: "abcd" } })).ok).toBe(false);
    expect(await readSetting(database().db, "aiProvider")).toBeNull();
  });
});

describe("the API key (story 246)", () => {
  it("is sealed before it is stored, and opens again only with the sealing key", async () => {
    await saved();
    const stored = await readSetting(database().db, "aiProvider");
    expect(JSON.stringify(stored)).not.toContain(KEY);
    expect(openSecret(stored?.key.sealed ?? "", SEALING_KEY)).toBe(KEY);
  });

  it("is needed the first time", async () => {
    expect(refusedWith(await saved({ ...DRAFT, newKey: "" }))).toEqual({
      newKey: "Paste the API key for this provider.",
    });
  });

  it("is kept when the Admin leaves it, and replaced when they paste a new one", async () => {
    await saved();
    const first = await readSetting(database().db, "aiProvider");
    expect(await saved({ ...DRAFT, callsPerMinute: "40", newKey: "" })).toEqual({
      ok: true,
      changes: 1,
    });
    expect((await readSetting(database().db, "aiProvider"))?.key).toEqual(first?.key);
    await saved({ ...DRAFT, newKey: "sk-test-another-key-0000" });
    expect((await readSetting(database().db, "aiProvider"))?.key.ending).toBe("0000");
  });

  it("must be pasted again when the provider changes", async () => {
    await saved();
    const change = { ...DRAFT, provider: "anthropic", model: "claude-sonnet-4-5-20250929" };
    expect(refusedWith(await saved({ ...change, newKey: "" }))).toEqual({
      newKey: "A new provider needs its own key. Paste it.",
    });
    expect((await saved(change)).ok).toBe(true);
  });

  it("cannot be saved when the server has no sealing key", async () => {
    const result = await changeAiProvider(database().db, { draft: DRAFT, admin, at, seal: null });
    expect(refusedWith(result)["newKey"]).toMatch(/SETTINGS_ENCRYPTION_KEY/);
    expect(await readSetting(database().db, "aiProvider")).toBeNull();
  });
});

describe("the history (story 241; ticket 30: changing the provider is recorded)", () => {
  it("says what changed, the key only by its last four characters", async () => {
    await saved();
    await saved({
      provider: "anthropic",
      model: "claude-sonnet-4-5-20250929",
      callsPerMinute: "30",
      newKey: "sk-ant-test-key-1234",
    });
    const lines = await settingsHistory(database().db);
    const latest = lines.slice(0, 3).map(({ what, from, to }) => ({ what, from, to }));
    expect(latest).toHaveLength(3);
    expect(latest).toEqual(
      expect.arrayContaining([
        { what: "AI Provider", from: "OpenAI", to: "Anthropic" },
        { what: "AI Provider: model", from: "gpt-4o-2024-08-06", to: "claude-sonnet-4-5-20250929" },
        { what: "AI Provider: API key", from: "A key ending in WXYZ", to: "A key ending in 1234" },
      ]),
    );
    expect(lines.slice(3)).toContainEqual(
      expect.objectContaining({ what: "AI Provider", from: "Not set", to: "OpenAI" }),
    );
    expect(lines[0]?.who).toBe("Bikash Admin");
    expect(JSON.stringify(lines)).not.toContain(KEY);
    expect(JSON.stringify(lines)).not.toContain("v1.");
  });

  it("says a replaced key even when it ends the same", async () => {
    await saved();
    await saved({ ...DRAFT, newKey: "sk-test-other-key-WXYZ" });
    const [line] = await settingsHistory(database().db);
    expect(line).toMatchObject({
      what: "AI Provider: API key",
      from: "A key ending in WXYZ",
      to: "A new key ending in WXYZ",
    });
  });
});
