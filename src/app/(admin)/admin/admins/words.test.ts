import { blockedWords, resultWords, stateWords } from "./words";

describe("what the Admins page says (stories 176 and 177; prototype: Admins)", () => {
  it("names each state in words", () => {
    expect(stateWords("invited")).toEqual({ text: "Invited, not joined yet", kind: "wait" });
    expect(stateWords("active")).toEqual({ text: "Active", kind: "ok" });
    expect(stateWords("deactivated")).toEqual({ text: "Deactivated", kind: "off" });
  });

  it("says why Deactivate is off", () => {
    expect(blockedWords("yourself")).toBe("You cannot deactivate yourself. Ask another Admin.");
    expect(blockedWords("last-active")).toBe("The last active Admin cannot be deactivated.");
    expect(blockedWords(null)).toBeNull();
  });

  it.each([
    [
      "invite",
      { ok: true, email: "a@b.co" },
      "Invite sent to a@b.co. The code works once, for 48 hours.",
    ],
    [
      "again",
      { ok: true, email: "a@b.co" },
      "A new one-time code was sent to a@b.co. The old one no longer works.",
    ],
    ["cancel", { ok: true, email: "a@b.co" }, "The invite to a@b.co was cancelled."],
    ["deactivate", { ok: true, name: "Bikash" }, "Bikash is deactivated."],
    ["reactivate", { ok: true, name: "Bikash" }, "Bikash can open the admin panel again."],
  ] as const)("confirms %s in a toast", (action, result, text) => {
    expect(resultWords(action, result)).toEqual({ text, failed: false });
  });

  it.each([
    [
      { ok: false, reason: "taken" },
      "This email already belongs to a Solvix account or an invite.",
    ],
    [{ ok: false, reason: "invalid" }, "Type an email address, like you@example.com."],
    [{ ok: false, reason: "yourself" }, "You cannot deactivate yourself. Ask another Admin."],
    [{ ok: false, reason: "last-active" }, "The last active Admin cannot be deactivated."],
    [
      { ok: false, reason: "not-found" },
      "That Admin or invite is no longer here. The list is up to date now.",
    ],
    [
      { ok: false, reason: "slow-down", retryAfterSeconds: 600 },
      "Too many tries. Please wait 10 minutes, then try again.",
    ],
    [
      { problem: "not-found" },
      "That Admin or invite is no longer here. The list is up to date now.",
    ],
  ] as const)("says why it was refused: %j", (result, text) => {
    expect(resultWords("invite", result)).toEqual({ text, failed: true });
  });
});
