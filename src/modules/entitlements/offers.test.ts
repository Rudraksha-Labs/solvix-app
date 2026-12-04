import { randomUUID } from "node:crypto";

import { recordPremiumPeriod, recordTrial } from "@/modules/premium";
import { changeSetting, readSetting, STARTING_SETTINGS } from "@/modules/settings";
import { freshTestDatabase } from "@tests/support/database";

import { mockOffers, useAllowance } from "./index";

/**
 * Ticket 24 (stories 56 and 67; ADR 0003): what the Tests page may offer for each Test Kind, read
 * from the Tier rules in Settings. Against a real PostgreSQL, with the clock injected.
 */

const database = freshTestDatabase();
const ADMIN = { id: randomUUID(), name: "Admin" };
const DAY = 24 * 60 * 60 * 1000;
const NOW = new Date("2026-12-10T06:00:00Z");
const days = (n: number): Date => new Date(NOW.getTime() + n * DAY);

async function setTier(rank: 0 | 1 | 2, change: (tier: TierOf) => TierOf): Promise<void> {
  const { db } = database();
  const tiers = await readSetting(db, "tiers");
  const value = tiers.map((tier, index) => (index === rank ? change(tier) : tier));
  expect((await changeSetting(db, { key: "tiers", value, admin: ADMIN })).ok).toBe(true);
}
type TierOf = (typeof STARTING_SETTINGS.tiers)[number];

async function spend(studentId: string, kind: "express" | "module", count: number): Promise<void> {
  for (let i = 0; i < count; i += 1)
    await database().db.transaction((tx) =>
      useAllowance(tx, { studentId, kind, at: NOW, attemptId: randomUUID() }),
    );
}

beforeEach(async () => {
  await changeSetting(database().db, {
    key: "tiers",
    value: STARTING_SETTINGS.tiers,
    admin: ADMIN,
  });
});

describe("what the Tests page may offer (ticket 24)", () => {
  it("on Basic: Express Mocks open with what is left, Module Mocks locked with what Plus gives", async () => {
    const studentId = randomUUID();
    await spend(studentId, "express", 3);
    const offers = await mockOffers(database().db, studentId, NOW);
    expect(offers.kinds.express).toEqual({ state: "open", left: 5 });
    expect(offers.kinds.module).toEqual({
      state: "locked",
      comesWith: "Plus",
      gives: [
        "20 Module Mocks this month, at the real exam length",
        "An estimated Band Score on every Module Mock",
        "A Band Score for each Writing Criterion",
      ],
    });
    expect(offers.restartsAt).toEqual(new Date("2026-12-31T18:15:00Z"));
  });

  it("opens Module Mocks during a Trial (story 67)", async () => {
    const studentId = randomUUID();
    await recordTrial(database().db, {
      studentId,
      tierRank: 1,
      startsAt: days(-1),
      endsAt: days(2),
    });
    const offers = await mockOffers(database().db, studentId, NOW);
    expect(offers.kinds.module).toEqual({ state: "open", left: 20 });
  });

  it("says none are left, offering Premium on Basic and a Trial but not on a paid Tier (story 56)", async () => {
    const basic = randomUUID();
    await spend(basic, "express", 8);
    expect((await mockOffers(database().db, basic, NOW)).kinds.express).toEqual({
      state: "none-left",
      offerPremium: true,
    });
    const plus = randomUUID();
    const period = { studentId: plus, tierRank: 1, startsAt: days(-1), endsAt: days(20) } as const;
    await recordPremiumPeriod(database().db, { ...period, createdBy: ADMIN.id });
    await setTier(1, (tier) => ({ ...tier, allowance: { ...tier.allowance, module: 1 } }));
    await spend(plus, "module", 1);
    expect((await mockOffers(database().db, plus, NOW)).kinds.module).toEqual({
      state: "none-left",
      offerPremium: false,
    });
  });

  it("follows the Settings: renamed or opened on Basic, the page changes at once (ADR 0003)", async () => {
    const studentId = randomUUID();
    await setTier(1, (tier) => ({ ...tier, name: "Silver" }));
    expect((await mockOffers(database().db, studentId, NOW)).kinds.module).toMatchObject({
      state: "locked",
      comesWith: "Silver",
    });
    await setTier(0, (tier) => ({ ...tier, allowance: { ...tier.allowance, module: 2 } }));
    expect((await mockOffers(database().db, studentId, NOW)).kinds.module).toEqual({
      state: "open",
      left: 2,
    });
  });

  it("locks with no Tier named when no Tier includes the kind", async () => {
    for (const rank of [0, 1, 2] as const)
      await setTier(rank, (tier) => ({ ...tier, allowance: { ...tier.allowance, module: 0 } }));
    expect((await mockOffers(database().db, randomUUID(), NOW)).kinds.module).toEqual({
      state: "locked",
      comesWith: null,
      gives: [],
    });
  });
});
