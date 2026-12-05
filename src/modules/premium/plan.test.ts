import { planApproval, type LivePeriod } from "./plan";

// Ticket 38 (stories 160 to 162 and 205; decision 73): what approving a request gives. A new
// request starts now; a renewal starts when the current Premium Period ends; an upgrade ends the
// lower Tier's period now and gives the higher Tier from now to the same end date.

const NOW = new Date("2026-12-05T06:00:00Z");
const DAY = 24 * 60 * 60 * 1000;
const days = (n: number): Date => new Date(NOW.getTime() + n * DAY);

const plus = (startsAt: Date, endsAt: Date, id = "p1"): LivePeriod => ({
  id,
  rank: 1,
  startsAt,
  endsAt,
});

describe("approving a new request (stories 162 and 205)", () => {
  it("starts now, for the Tier asked and the default length", () => {
    expect(
      planApproval({
        kind: "new",
        askedRank: 2,
        chosen: {},
        defaultMonths: 1,
        chain: [],
        at: NOW,
      }),
    ).toEqual({
      ok: true,
      tierRank: 2,
      startsAt: NOW,
      endsAt: new Date("2027-01-05T06:00:00Z"),
      endNow: null,
    });
  });

  it("takes the Tier and the length the Admin chose instead", () => {
    const plan = planApproval({
      kind: "new",
      askedRank: 2,
      chosen: { tierRank: 1, months: 3 },
      defaultMonths: 1,
      chain: [],
      at: NOW,
    });
    expect(plan).toMatchObject({ tierRank: 1, endsAt: new Date("2027-03-05T06:00:00Z") });
  });
});

describe("approving a renewal (story 160)", () => {
  it("starts when the current Premium Period ends, so renewing early costs nothing", () => {
    const plan = planApproval({
      kind: "renewal",
      askedRank: 1,
      chosen: { months: 2 },
      defaultMonths: 1,
      chain: [plus(days(-25), days(5))],
      at: NOW,
    });
    expect(plan).toEqual({
      ok: true,
      tierRank: 1,
      startsAt: days(5),
      endsAt: new Date("2027-02-10T06:00:00Z"),
      endNow: null,
    });
  });

  it("starts after the last period when one already follows", () => {
    const plan = planApproval({
      kind: "renewal",
      askedRank: 1,
      chosen: {},
      defaultMonths: 1,
      chain: [plus(days(-25), days(5)), plus(days(5), days(36), "p2")],
      at: NOW,
    });
    expect(plan).toMatchObject({ startsAt: days(36) });
  });

  it("starts now when the Premium Period ran out while the request waited", () => {
    const plan = planApproval({
      kind: "renewal",
      askedRank: 1,
      chosen: {},
      defaultMonths: 1,
      chain: [],
      at: NOW,
    });
    expect(plan).toMatchObject({ startsAt: NOW });
  });
});

describe("approving an upgrade (story 161; decision 73)", () => {
  it("gives the higher Tier from now to the same end date and ends the lower one now", () => {
    const plan = planApproval({
      kind: "upgrade",
      askedRank: 2,
      chosen: { tierRank: 1, months: 12 },
      defaultMonths: 1,
      chain: [plus(days(-10), days(20))],
      at: NOW,
    });
    expect(plan).toEqual({
      ok: true,
      tierRank: 2,
      startsAt: NOW,
      endsAt: days(20),
      endNow: "p1",
    });
  });

  it("is refused when the Student is no longer on the lower paid Tier", () => {
    const base = { kind: "upgrade", askedRank: 2, chosen: {}, defaultMonths: 1, at: NOW } as const;
    expect(planApproval({ ...base, chain: [] })).toEqual({ ok: false, reason: "changed" });
    expect(
      planApproval({ ...base, chain: [{ id: "m", rank: 2, startsAt: days(-1), endsAt: days(9) }] }),
    ).toEqual({ ok: false, reason: "changed" });
    expect(planApproval({ ...base, chain: [plus(days(2), days(30))] })).toEqual({
      ok: false,
      reason: "changed",
    });
  });
});
