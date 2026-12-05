import type { TiersSetting } from "@/lib/forms/settings";
import { STARTING_SETTINGS } from "@/modules/settings";

import { allowanceLine } from "./allowance";

const TIERS = STARTING_SETTINGS.tiers;

describe("what is left of a Monthly Allowance (story 52 to 57; decision 114)", () => {
  it.each([
    { what: "nothing used", rank: 0, extra: 0, used: 0, total: 8, left: 8 },
    { what: "some used", rank: 0, extra: 0, used: 3, total: 8, left: 5 },
    { what: "all used", rank: 0, extra: 0, used: 8, total: 8, left: 0 },
    { what: "never below nought", rank: 0, extra: 0, used: 11, total: 8, left: 0 },
    { what: "extra mocks added", rank: 0, extra: 2, used: 9, total: 10, left: 1 },
    { what: "the higher paid Tier", rank: 2, extra: 0, used: 1, total: 60, left: 59 },
  ] as const)("$what", ({ rank, extra, used, total, left }) => {
    const line = allowanceLine({ tiers: TIERS, rank, kind: "express", extra, used });
    expect(line).toEqual({ kind: "express", total, used, left, extra, comesWith: null });
    expect(Number.isInteger(line.left)).toBe(true);
  });

  it("names the first Tier that includes a kind its own Tier has none of", () => {
    const line = allowanceLine({ tiers: TIERS, rank: 0, kind: "module", extra: 0, used: 0 });
    expect(line).toEqual({
      ...{ kind: "module", total: 0, used: 0, left: 0, extra: 0 },
      comesWith: "Plus",
    });
  });

  it("names no Tier when no Tier includes the kind", () => {
    const noFull = (tier: TiersSetting[number]) => ({
      ...tier,
      allowance: { ...tier.allowance, full: 0 },
    });
    const none: TiersSetting = [noFull(TIERS[0]), noFull(TIERS[1]), noFull(TIERS[2])];
    const line = allowanceLine({ tiers: none, rank: 1, kind: "full", extra: 0, used: 0 });
    expect(line.comesWith).toBeNull();
  });

  it("names no Tier once an Admin has given extra mocks of that kind", () => {
    const line = allowanceLine({ tiers: TIERS, rank: 0, kind: "module", extra: 1, used: 0 });
    expect(line).toEqual({
      ...{ kind: "module", total: 1, used: 0, left: 1, extra: 1 },
      comesWith: null,
    });
  });
});
