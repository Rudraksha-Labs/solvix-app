import { changedSaid, endedSaid, turnedOnSaid } from "./words";

// Ticket 38 (stories 185 and 186): what the Student's Premium card says after a change.

const ENDS = new Date("2027-03-05T06:00:00Z");

describe("a Student's Premium card's words", () => {
  it("says what each change did", () => {
    expect(turnedOnSaid("Sita", { ok: true, tierName: "Max", endsAt: ENDS })).toEqual({
      text: "Sita has Max until 5 Mar 2027.",
      failed: false,
    });
    expect(endedSaid("Sita", { ok: true, freeTier: "Basic" }).text).toBe("Sita is on Basic now.");
    expect(changedSaid({ ok: true, endsAt: ENDS }).text).toBe(
      "The Premium Period now ends on 5 Mar 2027.",
    );
  });

  it("says each refusal", () => {
    expect(turnedOnSaid("Sita", { ok: false, reason: "paying" })).toEqual({
      text: "This Student is paying already. Change the end date instead.",
      failed: true,
    });
    expect(endedSaid("Sita", { ok: false, reason: "none" }).text).toMatch(/no Premium now/);
    expect(changedSaid({ ok: false, reason: "past" }).text).toMatch(/End early/);
    expect(changedSaid({ problem: "not-found" }).text).toBe("That Student is no longer here.");
    expect(changedSaid({ ok: false, reason: "odd" }).text).toMatch(/Check what you wrote/);
  });
});
