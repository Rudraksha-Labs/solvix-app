import {
  approveButton,
  approveLead,
  approvedSaid,
  headLine,
  outcomeWords,
  refusalWords,
  rejectedSaid,
  type DecidedRow,
} from "./words";

// Ticket 15 (stories 199 to 202; prototype: Admin, Consultancy links): what the page says. The
// Trial's Tier and days come from Settings, passed in (DS-9).

const TERMS = { tierName: "Plus", tierRank: 1, days: 3 } as const;
const ENDS = new Date("2026-12-13T06:00:00Z");
const TRIAL = { kind: "trial", tierName: "Plus", tierRank: 1, days: 3, endsAt: ENDS } as const;

describe("the page head", () => {
  it("counts the waiting links and says what approving starts", () => {
    expect(headLine(2, TERMS)).toBe(
      "2 links waiting, oldest first. Approving starts a 3-day Plus Trial.",
    );
    expect(headLine(1, TERMS)).toBe(
      "1 link waiting, oldest first. Approving starts a 3-day Plus Trial.",
    );
    expect(headLine(0, { ...TERMS, tierName: "Gold", days: 7 })).toBe(
      "No links are waiting. Approving starts a 7-day Gold Trial.",
    );
  });
});

describe("approving (story 200)", () => {
  it("says it links the Student and starts the Trial, or why no Trial starts", () => {
    expect(approveLead(TRIAL)).toBe("Links the Student and starts a 3-day Plus Trial.");
    expect(approveLead({ kind: "paying", tierName: "Max" })).toBe(
      "Links the Student. No Trial starts: they are already paying for Max.",
    );
    expect(approveLead({ kind: "had" })).toBe(
      "Links the Student. No Trial starts: a Student gets the Trial once, and they have had theirs.",
    );
    expect(approveButton(TRIAL)).toBe("Approve and start the Trial");
    expect(approveButton({ kind: "had" })).toBe("Approve the link");
  });

  it("tells the Admin what was done, with the Trial's end", () => {
    const result = {
      ok: true,
      consultancy: "Himal Education",
      trial: { tierName: "Plus", days: 3, endsAt: ENDS },
      noTrial: null,
    } as const;
    expect(approvedSaid("Kabita Magar", result)).toEqual({
      text: "Approved. Kabita Magar is linked to Himal Education and has Plus on Trial until 13 Dec 2026. They are told.",
      failed: false,
    });
    expect(approvedSaid("Kabita Magar", { ...result, trial: null, noTrial: "had" }).text).toBe(
      "Approved. Kabita Magar is linked to Himal Education. They are told.",
    );
  });
});

describe("rejecting (story 201) and refusals", () => {
  it("says the Student is told", () => {
    expect(rejectedSaid("Kabita Magar")).toEqual({
      text: "Rejected. Kabita Magar is told why and is not linked.",
      failed: false,
    });
  });

  it("explains a link decided already, one gone, and a missing reason", () => {
    expect(refusalWords("decided").text).toBe(
      "Another Admin has decided this link already. The list is up to date now.",
    );
    expect(refusalWords("not-found").text).toBe(
      "That link is no longer here. The list is up to date now.",
    );
    expect(refusalWords("invalid").text).toBe("Write a reason. The Student reads it.");
    expect(refusalWords("anything").failed).toBe(true);
  });
});

describe("a decided link's outcome (story 202)", () => {
  const row: DecidedRow = {
    linkId: "l",
    name: "Kabita Magar",
    consultancy: "Himal Education",
    state: "approved",
    decidedBy: "Bikash Admin",
    decidedAt: ENDS,
    reason: null,
    trial: { tierName: "Plus", days: 3 },
  };

  it("says linked with the Trial, linked without one, or the reason given", () => {
    expect(outcomeWords(row)).toBe("Linked. A 3-day Plus Trial started.");
    expect(outcomeWords({ ...row, trial: null })).toBe("Linked, without a Trial.");
    expect(outcomeWords({ ...row, state: "rejected", trial: null, reason: "Not known" })).toBe(
      "Not linked. Reason given to the Student: Not known",
    );
  });
});
