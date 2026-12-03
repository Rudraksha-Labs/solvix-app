import { STARTING_TIER_NAMES } from "@/modules/settings";

import { studentTier } from "./index";

describe("the Tier a Student is shown on (story 43)", () => {
  it("is the free Tier, rank 0, named by the Settings, until Premium exists (ticket 14)", () => {
    expect(studentTier()).toEqual({ rank: 0, name: STARTING_TIER_NAMES[0] });
  });
});
