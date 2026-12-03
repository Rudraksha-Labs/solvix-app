import { SOMETHING_WRONG } from "../../(auth)/_components/refusal";
import { acceptedWords, answerOf, askLead, settingsLead, trialBegins, trialWords } from "./words";

// Ticket 13 (stories 3, 4 and 19): what the Partner Code pop-up and Settings say. The Trial's
// Tier and days come from Settings (ADR 0003), so they are passed in, never written here.

const offer = { days: 3, tierName: "Plus" };

describe("the Trial in words (story 4)", () => {
  it("names the days and the Tier from Settings", () => {
    expect(trialWords(offer)).toBe("3-day Plus Trial");
    expect(trialWords({ days: 7, tierName: "Max" })).toBe("7-day Max Trial");
  });

  it("is said in the pop-up's lead and in Settings", () => {
    expect(askLead(offer)).toBe(
      "If a Consultancy gave you a Partner Code, type it here. An Admin approves the link, and then you get a 3-day Plus Trial.",
    );
    expect(settingsLead(offer)).toBe(
      "You are not linked to a Consultancy. If one sent you here, enter its Partner Code. An Admin approves the link, and your 3-day Plus Trial begins then.",
    );
  });
});

describe("a code accepted (story 4)", () => {
  it("confirms the Consultancy's name, that an Admin will approve, and when the Trial begins", () => {
    expect(acceptedWords("Himal Education", offer)).toEqual({
      title: "Code accepted: Himal Education",
      line: "Your link to Himal Education now waits for an Admin to approve it. Your 3-day Plus Trial begins when it is approved.",
    });
  });
});

describe("a Student who cannot have a Trial (story 31, ticket 15)", () => {
  it("is never promised one", () => {
    expect(askLead(null)).toBe(
      "If a Consultancy gave you a Partner Code, type it here. An Admin approves the link.",
    );
    expect(settingsLead(null)).toBe(
      "You are not linked to a Consultancy. If one sent you here, enter its Partner Code. An Admin approves the link.",
    );
    expect(acceptedWords("Himal Education", null).line).toBe(
      "Your link to Himal Education now waits for an Admin to approve it.",
    );
    expect(trialBegins(offer)).toBe(" Your 3-day Plus Trial begins when it is approved.");
    expect(trialBegins(null)).toBe("");
  });
});

describe("the answer to a code (story 4)", () => {
  it("is accepted with the Consultancy's name", () => {
    expect(answerOf({ ok: true, data: { ok: true, consultancy: "Himal" } }, "ask")).toEqual({
      accepted: "Himal",
    });
  });

  it.each([
    ["unknown", "ask", "We do not know that code. Check it, or skip for now."],
    ["unknown", "settings", "We do not know that code. Check it with your Consultancy."],
    ["invalid", "ask", "Type the code, or skip for now."],
    ["invalid", "settings", "Type the code your Consultancy gave you."],
    ["already", "ask", "You have already sent a Partner Code. See it in Settings."],
    ["not-found", "ask", SOMETHING_WRONG],
  ] as const)("says what to do for %s (%s)", (reason, where, words) => {
    expect(answerOf({ ok: true, data: { ok: false, reason } }, where)).toEqual({ problem: words });
  });

  it("says how long to wait after too many tries", () => {
    const slow = { ok: false, reason: "slow-down", retryAfterSeconds: 600 } as const;
    expect(answerOf({ ok: true, data: slow }, "ask")).toEqual({
      problem: "Too many tries. Please wait 10 minutes, then try again.",
    });
  });

  it("says something went wrong when the request itself was refused", () => {
    const refused = { ok: false, error: { code: "forbidden", message: "x" } } as const;
    expect(answerOf(refused, "ask")).toEqual({ problem: SOMETHING_WRONG });
  });
});
