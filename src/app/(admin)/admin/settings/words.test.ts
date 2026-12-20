import { STARTING_SETTINGS } from "@/modules/settings";

import {
  notSavedWords,
  saveOutcome,
  SAVED,
  tierFieldsOf,
  trialFieldsOf,
  premiumFieldsOf,
  withProvider as switchProvider,
} from "./words";

describe("what the Settings page says (prototype: Admin, Settings)", () => {
  it("says a saved change is live at once (story 240)", () => {
    expect(saveOutcome({ ok: true, data: { ok: true, changes: 2 } })).toEqual({ kind: "saved" });
    expect(SAVED).toBe("Saved. This is live now.");
  });

  it("keeps the module's reasons for a refused change (story 242)", () => {
    const problems = { "1.allowance.express": "Express Mocks: give a whole number, 0 or more." };
    expect(saveOutcome({ ok: true, data: { ok: false, problems } })).toEqual({
      kind: "problems",
      problems,
    });
  });

  it("says something went wrong, never what was sent, for any other answer", () => {
    const failed = {
      kind: "failed",
      message: "Not saved. Something went wrong. Please try again.",
    };
    expect(saveOutcome({ ok: true, data: { problem: "not-found" } })).toEqual(failed);
    expect(
      saveOutcome({ ok: false, error: { code: "server_error", message: "Something went wrong." } }),
    ).toEqual(failed);
    expect(saveOutcome(null)).toEqual(failed);
  });

  it("says one problem in full and many as a count (prototype)", () => {
    expect(notSavedWords({ "0.name": "A Tier needs a name." })).toBe(
      "Not saved. A Tier needs a name.",
    );
    expect(notSavedWords({ "0.name": "a", "1.name": "b" })).toBe(
      "Not saved. 2 values cannot be saved. Each is marked below.",
    );
  });

  it("fills the forms from the stored values, as typed text", () => {
    expect(tierFieldsOf(STARTING_SETTINGS.tiers[1])).toEqual({
      name: "Plus",
      price: "",
      description: "",
      allowance: { express: "40", module: "20", full: "5" },
      result: { bandScore: true, explanations: false, writingMarking: "bands" },
    });
    expect(tierFieldsOf({ ...STARTING_SETTINGS.tiers[2], price: 2500 }).price).toBe("2500");
    expect(premiumFieldsOf(STARTING_SETTINGS.premium)).toEqual({
      paymentInstructions: "",
      priceLine: "Pay the price of the Tier you choose: {prices}.",
      paymentMethods: [],
      defaultPeriodMonths: "1",
    });
    expect(trialFieldsOf(STARTING_SETTINGS.trial)).toEqual({ tierRank: "1", days: "3" });
  });
});

// Owner, 10 December 2026: picking a provider fills in its suggested model and calls a minute.
describe("the AI Provider form's defaults", () => {
  const blank = { provider: "google", model: "", callsPerMinute: "30", newKey: "" } as const;

  it("fills in the new provider's model and calls a minute", () => {
    expect(switchProvider(blank, "groq")).toEqual({
      provider: "groq",
      model: "openai/gpt-oss-120b",
      callsPerMinute: "10",
      newKey: "",
    });
  });

  it("keeps a model and calls the Admin typed", () => {
    const typed = { ...blank, model: "gemini-2.5-pro-002", callsPerMinute: "12" };
    expect(switchProvider(typed, "groq")).toMatchObject({
      model: "gemini-2.5-pro-002",
      callsPerMinute: "12",
    });
  });
});
