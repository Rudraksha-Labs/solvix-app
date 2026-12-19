import { HOSTILE_STRINGS } from "@tests/support/hostile-input";

import {
  AI_PROVIDER_DEFAULTS,
  AI_PROVIDERS,
  aiProviderDraft,
  aiProviderForm,
  aiProviderSetting,
  keyEnding,
  modelExample,
  modelProblem,
} from "./ai-provider";
import { settingProblems } from "./settings";

// Ticket 30 (stories 244 to 246): the AI Provider's draft and stored value. The model is an exact
// pinned id, never an alias; calls a minute is a whole number; a new key looks like a whole key.

const DRAFT = {
  provider: "openai",
  model: "gpt-4o-2024-08-06",
  callsPerMinute: "30",
  newKey: "sk-test-0123456789abcdef",
};

describe("the pinned model (story 244)", () => {
  it.each([
    ["google", "gemini-2.0-flash-001"],
    ["google", "gemini-1.5-pro-002"],
    ["google", "gemini-2.5-flash-preview-05-20"],
    ["google", "gemini-2.5-flash-preview-09-2025"],
    ["openai", "gpt-4o-2024-08-06"],
    ["openai", "gpt-4.1-mini-2025-04-14"],
    ["anthropic", "claude-sonnet-4-5-20250929"],
    ["anthropic", "claude-3-5-haiku-20241022"],
  ] as const)("takes %s's %s", (provider, model) => {
    expect(modelProblem(provider, model)).toBeNull();
  });

  it.each([
    ["google", "gemini-2.5-flash"],
    ["google", "gemini-flash-latest"],
    ["google", "gemini-1.5-pro-latest"],
    ["openai", "gpt-4o"],
    ["openai", "chatgpt-4o-latest"],
    ["anthropic", "claude-sonnet-4-5"],
    ["anthropic", "claude-3-5-haiku-latest"],
    ["openai", "claude-sonnet-4-5-20250929"],
  ] as const)("refuses %s's alias %s with the reason and an example", (provider, model) => {
    expect(modelProblem(provider, model)).toBe(
      `That name can point to a newer model later, so Marking could change. Give the exact, pinned version, such as ${modelExample(provider)}.`,
    );
  });

  it("asks for a name when there is none, and refuses one that is not an id", () => {
    expect(modelProblem("google", "")).toBe(
      "Give the model's exact name, such as gemini-2.0-flash-001.",
    );
    expect(modelProblem("anthropic", "Claude Sonnet")).toMatch(/^Use the model's id/);
  });

  it("has an example that is itself pinned, for every provider", () => {
    AI_PROVIDERS.forEach((provider) => {
      expect(modelProblem(provider, modelExample(provider))).toBeNull();
    });
  });
});

describe("the Admin's draft", () => {
  it("is read with calls a minute as a number and the key trimmed", () => {
    expect(aiProviderDraft.parse({ ...DRAFT, newKey: "  sk-test-0123456789abcdef " })).toEqual({
      ...DRAFT,
      callsPerMinute: 30,
    });
  });

  it("may keep the saved key", () => {
    expect(aiProviderDraft.parse({ ...DRAFT, newKey: "" }).newKey).toBe("");
  });

  it.each([
    ["model", { model: "gpt-4o" }],
    ["callsPerMinute", { callsPerMinute: "0" }],
    ["callsPerMinute", { callsPerMinute: "601" }],
    ["callsPerMinute", { callsPerMinute: "2.5" }],
    ["newKey", { newKey: "short" }],
    ["newKey", { newKey: "sk has spaces in it" }],
    ["newKey", { newKey: "x".repeat(301) }],
    ["provider", { provider: "mistral" }],
  ])("refuses a wrong %s with a reason under it", (path, change) => {
    expect(settingProblems(aiProviderDraft, { ...DRAFT, ...change })).toHaveProperty(path);
  });

  it("refuses unknown and missing fields", () => {
    expect(aiProviderDraft.safeParse({ ...DRAFT, key: "x" }).success).toBe(false);
    expect(aiProviderDraft.safeParse({ provider: "openai" }).success).toBe(false);
  });

  it.each(HOSTILE_STRINGS)("refuses %s as a model", (text) => {
    expect(aiProviderDraft.safeParse({ ...DRAFT, model: text }).success).toBe(false);
  });

  it("comes as one JSON field from the page", () => {
    const data = new FormData();
    data.set("value", JSON.stringify(DRAFT));
    expect(aiProviderForm.checkFormData(data)).toMatchObject({ ok: true });
  });
});

describe("the stored value", () => {
  const stored = {
    provider: "anthropic",
    model: "claude-sonnet-4-5-20250929",
    callsPerMinute: 30,
    key: { sealed: "v1.abc.def.ghi", ending: "WXYZ" },
  };

  it("is null until first saved, then the sealed key and its ending", () => {
    expect(aiProviderSetting.parse(null)).toBeNull();
    expect(aiProviderSetting.parse(stored)).toEqual(stored);
  });

  it("never holds a key in plain text or an alias", () => {
    expect(
      aiProviderSetting.safeParse({ ...stored, key: { sealed: "sk-plain", ending: "lain" } })
        .success,
    ).toBe(false);
    expect(aiProviderSetting.safeParse({ ...stored, model: "claude-sonnet-4-5" }).success).toBe(
      false,
    );
  });

  it("shows only a key's last four characters", () => {
    expect(keyEnding("sk-test-0123456789WXYZ")).toBe("WXYZ");
  });
});

// Owner, 10 December 2026: Groq is a provider too, and each provider has a suggested model and
// calls a minute, so only the API key has to be typed.
describe("Groq and each provider's defaults", () => {
  it("offers Groq", () => {
    expect(AI_PROVIDERS).toContain("groq");
  });

  it.each(["openai/gpt-oss-20b", "openai/gpt-oss-120b", "llama-3.3-70b-versatile"])(
    "takes Groq's model id %s",
    (model) => {
      expect(modelProblem("groq", model)).toBeNull();
    },
  );

  it.each(["openai/gpt-oss-latest", "a/b/c", "openai/", "OpenAI/GPT"])(
    "refuses %s for Groq",
    (model) => {
      expect(modelProblem("groq", model)).not.toBeNull();
    },
  );

  it("suggests a model each provider accepts as pinned, Groq's being openai/gpt-oss-120b", () => {
    for (const provider of AI_PROVIDERS)
      expect(modelProblem(provider, AI_PROVIDER_DEFAULTS[provider].model)).toBeNull();
    expect(AI_PROVIDER_DEFAULTS.groq).toEqual({ model: "openai/gpt-oss-120b", callsPerMinute: 10 });
  });
});
