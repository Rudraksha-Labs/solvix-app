import { randomUUID } from "node:crypto";

import { changeSetting, readSetting } from "@/modules/settings";
import { freshTestDatabase } from "@tests/support/database";

import { studentTier } from "./index";

const database = freshTestDatabase();

describe("the Tier a Student is shown on (story 43)", () => {
  it("is the free Tier, rank 0, named by the Settings, until Premium exists (ticket 14)", async () => {
    expect(await studentTier(database().db)).toEqual({ rank: 0, name: "Basic" });
  });

  it("follows a renamed Tier at once (story 240)", async () => {
    const { db } = database();
    const [basic, ...paid] = await readSetting(db, "tiers");
    const admin = { id: randomUUID(), name: "Bikash Admin" };
    const value = [{ ...basic, name: "Starter" }, ...paid];
    expect((await changeSetting(db, { key: "tiers", value, admin })).ok).toBe(true);
    expect(await studentTier(db)).toEqual({ rank: 0, name: "Starter" });
  });
});
