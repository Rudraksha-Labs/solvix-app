import {
  activeSaid,
  allowanceWords,
  extraSaid,
  historyWhat,
  linkStateWords,
  requestKindWords,
  requestStateWords,
  trialEndedSaid,
  trialStartedSaid,
  trialWords,
} from "./student-words";

// Ticket 40 (stories 184 and 187 to 191): what one Student's page says.

const NOW = new Date("2026-12-05T06:00:00Z");
const DAY = 24 * 60 * 60 * 1000;
const trial = {
  tierName: "Plus",
  startsAt: new Date(NOW.getTime() - DAY),
  endsAt: new Date(NOW.getTime() + 2 * DAY),
  days: 3,
  running: true,
};

describe("the Trial in words (story 187)", () => {
  it("says a running Trial's dates and days left, and an ended one is had once", () => {
    const facts = { link: "approved", paying: false, now: NOW } as const;
    expect(trialWords(trial, facts)).toBe("Plus Trial, 4 Dec 2026 to 7 Dec 2026: 2 days left.");
    expect(trialWords({ ...trial, running: false }, facts)).toBe(
      "Had a 3-day Plus Trial, from 4 Dec 2026; it ended on 7 Dec 2026. A Student gets the Trial once.",
    );
  });

  it("says why there is none", () => {
    const now = NOW;
    expect(trialWords(null, { link: "approved", paying: false, now })).toBe("Not had one.");
    expect(trialWords(null, { link: "approved", paying: true, now })).toBe(
      "Not had one; this Student is paying.",
    );
    expect(trialWords(null, { link: "waiting", paying: false, now })).toBe(
      "Starts when the link is approved.",
    );
    expect(trialWords(null, { link: null, paying: false, now })).toBe(
      "None. Only a Student linked to a Consultancy gets a Trial.",
    );
    expect(trialWords(null, { link: "rejected", paying: false, now })).toContain("None.");
  });

  it("names the link's state", () => {
    expect(linkStateWords("approved")).toBe("Linked");
    expect(linkStateWords("waiting")).toBe("Waiting for approval");
    expect(linkStateWords("rejected")).toBe("Not approved");
    expect(linkStateWords(null)).toBe("None");
  });
});

describe("the Monthly Allowance and the requests (story 184)", () => {
  it("says what is left, the extra mocks included, and that Full Mocks are coming", () => {
    expect(allowanceWords({ kind: "module", total: 10, left: 3, extra: 2 })).toEqual({
      label: "Module Mocks",
      text: "3 of 10 left",
      sub: "Includes 2 extra.",
    });
    expect(allowanceWords({ kind: "full", total: 0, left: 0, extra: 0 })).toEqual({
      label: "Full Mocks",
      text: "0 of 0 left",
      sub: "Full Mocks are coming soon.",
    });
  });

  it("names a request's kind and state", () => {
    expect(requestKindWords("renewal")).toBe("Renewal");
    expect(requestStateWords("rejected")).toBe("Not approved");
    expect(requestStateWords("cancelled")).toBe("Cancelled");
  });
});

describe("the history of actions (story 191)", () => {
  it("reads on from the Admin's name", () => {
    expect(historyWhat("Deactivated the account")).toBe("deactivated the account.");
    expect(historyWhat("gave 2 extra Module Mocks for 2026-12")).toBe(
      "gave 2 extra Module Mocks for 2026-12.",
    );
    expect(historyWhat("Signed up.")).toBe("signed up.");
  });
});

describe("what each change did or why it was refused (stories 187 to 189)", () => {
  it("says a Trial ended or started", () => {
    expect(trialEndedSaid("Sita", { ok: true, freeTier: "Basic" })).toEqual({
      text: "Sita's Trial has ended. They are on Basic now.",
      failed: false,
    });
    expect(trialStartedSaid("Sita", { ok: true, tierName: "Plus", endsAt: trial.endsAt })).toEqual({
      text: "Sita has a Plus Trial until 7 Dec 2026.",
      failed: false,
    });
  });

  it.each([
    ["none", "No Trial is running now."],
    ["paying", "This Student is paying"],
    ["had", "A Student gets the Trial once."],
    ["not-linked", "Only a Student linked"],
    ["invalid", "Check what you wrote"],
    ["something else", "Check what you wrote"],
  ])("explains %s", (reason, words) => {
    expect(trialStartedSaid("Sita", { ok: false, reason }).text).toContain(words);
  });

  it("says an account changed, and that a missing Student is gone", () => {
    expect(activeSaid(false, { ok: true, name: "Sita" }).text).toBe(
      "Sita's account is deactivated.",
    );
    expect(activeSaid(true, { ok: true, name: "Sita" }).text).toBe("Sita can log in again.");
    expect(activeSaid(true, { problem: "not-found" })).toEqual({
      text: "That Student is no longer here.",
      failed: true,
    });
  });

  it("says how many extra mocks were given", () => {
    expect(extraSaid("Sita", { ok: true, amount: 2, kind: "module" }).text).toBe(
      "2 extra Module Mocks given to Sita.",
    );
    expect(extraSaid("Sita", { ok: true, amount: 1, kind: "express" }).text).toBe(
      "1 extra Express Mock given to Sita.",
    );
    expect(extraSaid("Sita", { ok: false, problems: { amount: "x" } }).failed).toBe(true);
    expect(extraSaid("Sita", { problem: "not-found" }).failed).toBe(true);
    expect(extraSaid("Sita", { ok: false, reason: "not-found" }).text).toBe(
      "That Student is no longer here.",
    );
  });
});
