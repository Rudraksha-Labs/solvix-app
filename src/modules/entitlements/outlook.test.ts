import { randomUUID } from "node:crypto";

import { recordPremiumPeriod, recordTrial } from "@/modules/premium";
import { changeSetting, readSetting, STARTING_SETTINGS } from "@/modules/settings";
import { freshTestDatabase } from "@tests/support/database";

import { tierOutlook } from "./index";

/**
 * Ticket 33 (stories 37 and 39; ADR 0003): what Home shows about the Tiers, read from Settings:
 * does the Student's Tier give a Band Score, which Tier does, and what the Tiers above add.
 * Against a real PostgreSQL, with the clock injected.
 */

const database = freshTestDatabase();
const ADMIN = { id: randomUUID(), name: "Admin" };
const DAY = 24 * 60 * 60 * 1000;
const NOW = new Date("2026-12-10T06:00:00Z");
const days = (n: number): Date => new Date(NOW.getTime() + n * DAY);

type TierOf = (typeof STARTING_SETTINGS.tiers)[number];

async function setTiers(change: (tier: TierOf, rank: number) => TierOf): Promise<void> {
  const { db } = database();
  const tiers = await readSetting(db, "tiers");
  const value = tiers.map((tier, rank) => change(tier, rank));
  expect((await changeSetting(db, { key: "tiers", value, admin: ADMIN })).ok).toBe(true);
}

beforeEach(async () => {
  await changeSetting(database().db, {
    key: "tiers",
    value: STARTING_SETTINGS.tiers,
    admin: ADMIN,
  });
});

describe("what Home shows about the Tiers (ticket 33)", () => {
  it("on Basic: no Band Score, which comes with Plus, and what Plus and Max add with their prices", async () => {
    await setTiers((tier, rank) => ({ ...tier, price: rank === 0 ? null : rank * 1500 }));
    const outlook = await tierOutlook(database().db, randomUUID(), NOW);
    expect(outlook.bandScore).toBe(false);
    expect(outlook.bandComesWith).toBe("Plus");
    expect(outlook.above).toEqual([
      {
        name: "Plus",
        rank: 1,
        price: 1500,
        bandScore: true,
        gives: [
          "20 Module Mocks this month, at the real exam length",
          "An estimated Band Score on every Module Mock",
          "A Band Score for each Writing Criterion",
        ],
      },
      {
        name: "Max",
        rank: 2,
        price: 3000,
        bandScore: true,
        gives: [
          "30 Module Mocks this month, at the real exam length",
          "An estimated Band Score on every Module Mock",
          "Why each answer is right",
          "What went wrong in your Writing",
        ],
      },
    ]);
  });

  it("during a Trial: the Trial's Tier gives the Band Score, and only Max is above it", async () => {
    const studentId = randomUUID();
    await recordTrial(database().db, {
      studentId,
      tierRank: 1,
      startsAt: days(-1),
      endsAt: days(2),
    });
    const outlook = await tierOutlook(database().db, studentId, NOW);
    expect(outlook.bandScore).toBe(true);
    expect(outlook.above.map((tier) => tier.name)).toEqual(["Max"]);
  });

  it("on Max: nothing above", async () => {
    const studentId = randomUUID();
    const period = { studentId, tierRank: 2, startsAt: days(-1), endsAt: days(20) } as const;
    await recordPremiumPeriod(database().db, { ...period, createdBy: ADMIN.id });
    expect((await tierOutlook(database().db, studentId, NOW)).above).toEqual([]);
  });

  it("follows a change in Settings at once: renamed Tiers, a Band Score on Basic, none anywhere", async () => {
    await setTiers((tier, rank) =>
      rank === 0
        ? { ...tier, name: "Free", result: { ...tier.result, bandScore: true } }
        : { ...tier, name: rank === 1 ? "Silver" : "Gold" },
    );
    const renamed = await tierOutlook(database().db, randomUUID(), NOW);
    expect(renamed.bandScore).toBe(true);
    expect(renamed.bandComesWith).toBe("Free");
    expect(renamed.above.map((tier) => tier.name)).toEqual(["Silver", "Gold"]);
    await setTiers((tier) => ({
      ...tier,
      result: { bandScore: false, explanations: false, writingMarking: "none" },
    }));
    const none = await tierOutlook(database().db, randomUUID(), NOW);
    expect(none.bandComesWith).toBeNull();
    expect(none.above.every((tier) => !tier.bandScore)).toBe(true);
  });
});
