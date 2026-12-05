import {
  amountWords,
  approveButton,
  approvedSaid,
  askWords,
  earlierWords,
  headLine,
  outcomeWords,
  periodWords,
  refusalWords,
  rejectedSaid,
} from "./words";

// Ticket 38 (stories 203 to 207; prototype: Admin, Premium Requests): what the page says.

const NOW = new Date("2026-12-05T06:00:00Z");
const ENDS = new Date("2027-01-05T06:00:00Z");

describe("the Premium Requests page's words", () => {
  it("counts the waiting requests", () => {
    expect(headLine(0)).toBe("No requests are waiting.");
    expect(headLine(1)).toBe("1 request waiting, oldest first.");
    expect(headLine(3)).toBe("3 requests waiting, oldest first.");
  });

  it("says what each kind asks for, and the amount", () => {
    expect(askWords("new", "Max")).toBe("asks for Max");
    expect(askWords("renewal", "Plus")).toBe("asks to renew Plus");
    expect(askWords("upgrade", "Max")).toBe("asks to upgrade to Max");
    expect(amountWords(2500)).toBe("Rs 2,500");
    expect(amountWords(null)).toBe("No price was set");
  });

  it("says an earlier request in one line", () => {
    expect(
      earlierWords({ tierName: "Plus", kind: "renewal", state: "rejected", sentAt: NOW }),
    ).toBe("Plus, renewal, not approved, sent 5 Dec 2026");
    expect(earlierWords({ tierName: "Max", kind: "new", state: "cancelled", sentAt: NOW })).toBe(
      "Max, cancelled by the Student, sent 5 Dec 2026",
    );
  });

  it("says the period an approval gives, and the button", () => {
    expect(periodWords(NOW, ENDS, NOW)).toBe("Today, 5 Dec 2026, to 5 Jan 2027");
    expect(periodWords(new Date("2026-12-20T06:00:00Z"), ENDS, NOW)).toBe(
      "From 20 Dec 2026, to 5 Jan 2027",
    );
    expect(approveButton("Max", ENDS, false)).toBe("Approve: Max until 5 Jan 2027");
    expect(approveButton("Max", ENDS, true)).toBe("Approve the upgrade: Max until 5 Jan 2027");
  });

  it("says what happened after a decision, and each refusal", () => {
    expect(approvedSaid("Sita", { ok: true, kind: "new", tierName: "Max", endsAt: ENDS })).toEqual({
      text: "Approved. Sita has Max until 5 Jan 2027. They are told by email.",
      failed: false,
    });
    expect(
      approvedSaid("Sita", { ok: true, kind: "upgrade", tierName: "Max", endsAt: ENDS }).text,
    ).toMatch(/^Upgrade approved\./);
    expect(approvedSaid("Sita", { ok: false, reason: "changed" }).text).toMatch(/upgrade cannot/);
    expect(approvedSaid("Sita", { problem: "not-found" }).failed).toBe(true);
    expect(rejectedSaid("Sita", { ok: true, tierName: "Max" })).toEqual({
      text: "Rejected. Sita is told why by email.",
      failed: false,
    });
    expect(rejectedSaid("Sita", { ok: false, reason: "invalid" }).text).toBe(
      "Write a reason. The Student reads it.",
    );
    expect(rejectedSaid("Sita", { ok: false, reason: "decided" }).text).toMatch(/already/);
    expect(rejectedSaid("Sita", { problem: "not-found" }).failed).toBe(true);
    expect(refusalWords("something else").text).toMatch(/no longer here/);
  });

  it("says the outcome of a decided request", () => {
    const period = { startsAt: NOW, endsAt: ENDS };
    expect(
      outcomeWords({ state: "rejected", kind: "new", reason: "Wrong amount", period: null }),
    ).toBe("Wrong amount");
    expect(outcomeWords({ state: "approved", kind: "new", reason: null, period })).toBe(
      "Until 5 Jan 2027",
    );
    expect(outcomeWords({ state: "approved", kind: "upgrade", reason: null, period })).toBe(
      "Until 5 Jan 2027 (upgrade, the same end date)",
    );
    expect(outcomeWords({ state: "approved", kind: "renewal", reason: null, period })).toBe(
      "From 5 Dec 2026, until 5 Jan 2027",
    );
    expect(outcomeWords({ state: "approved", kind: "new", reason: null, period: null })).toBe("");
  });
});
