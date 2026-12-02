import { refusalText, slowDownText } from "./refusal";

const WORDS = { wrong: "That code is not right." };

describe("how long to wait, in words (story 14)", () => {
  it.each([
    [1, "Too many tries. Please wait 1 minute, then try again."],
    [60, "Too many tries. Please wait 1 minute, then try again."],
    [61, "Too many tries. Please wait 2 minutes, then try again."],
    [900, "Too many tries. Please wait 15 minutes, then try again."],
    [3540, "Too many tries. Please wait 59 minutes, then try again."],
    [3600, "Too many tries. Please wait 1 hour, then try again."],
    [7200, "Too many tries. Please wait 2 hours, then try again."],
  ])("%i seconds reads %j", (seconds, words) => {
    expect(slowDownText(seconds)).toBe(words);
  });
});

describe("what a refused form says", () => {
  it("says nothing before it is sent, or when it was not refused", () => {
    expect(refusalText(null, WORDS)).toBeNull();
    expect(refusalText({ ok: true, data: { sent: true } }, WORDS)).toBeNull();
    expect(refusalText({ ok: true, data: null }, WORDS)).toBeNull();
  });

  it("words the problem the server named", () => {
    expect(refusalText({ ok: true, data: { problem: "wrong" } }, WORDS)).toBe(
      "That code is not right.",
    );
  });

  it("says how long to wait when slowed down", () => {
    const state = { ok: true, data: { problem: "slow-down", retryAfterSeconds: 900 } } as const;
    expect(refusalText(state, WORDS)).toBe(
      "Too many tries. Please wait 15 minutes, then try again.",
    );
  });

  it("says something went wrong for a problem it has no words for, or a server error", () => {
    const failed = { ok: false, error: { code: "server_error", message: "x" } } as const;
    for (const state of [{ ok: true, data: { problem: "other" } } as const, failed]) {
      expect(refusalText(state, WORDS)).toBe("Something went wrong. Please try again.");
    }
  });
});
