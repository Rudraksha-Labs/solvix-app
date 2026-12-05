import { randomUUID } from "node:crypto";

import { recordPremiumPeriod, recordTrial } from "@/modules/premium";
import { changeSetting, readSetting, STARTING_SETTINGS } from "@/modules/settings";
import { freshTestDatabase } from "@tests/support/database";

import { requestTerms, tiersPage } from "./index";

/**
 * Ticket 37 (stories 28 and 150 to 156; ADR 0003): the Tiers page as Entitlements answers it,
 * with every name, allowance and price from Settings, and the terms of a request for a choice.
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

const PRICED = (tier: TierOf, rank: number): TierOf => ({
  ...tier,
  price: [null, 1500, 2500][rank] ?? null,
});

async function onPlan(rank: 1 | 2, start: number, end: number): Promise<string> {
  const studentId = randomUUID();
  await recordPremiumPeriod(database().db, {
    ...{ studentId, tierRank: rank, startsAt: days(start), endsAt: days(end) },
    createdBy: ADMIN.id,
  });
  return studentId;
}

beforeEach(async () => {
  await changeSetting(database().db, {
    key: "tiers",
    value: STARTING_SETTINGS.tiers,
    admin: ADMIN,
  });
  await setTiers(PRICED);
});

describe("the Tiers page (story 150)", () => {
  it("shows the three Tiers with what each includes, its allowance and price, from Settings", async () => {
    const page = await tiersPage(database().db, randomUUID(), NOW);
    expect(page.tiers.map((tier) => [tier.rank, tier.name, tier.price])).toEqual([
      [0, "Basic", null],
      [1, "Plus", 1500],
      [2, "Max", 2500],
    ]);
    const words = (rank: number) => page.tiers[rank]?.includes.map((line) => line.text);
    expect(words(0)).toContain("The correct answers after every test");
    expect(words(0)).not.toContain("An estimated Band Score on every Module Mock");
    expect(words(1)).toContain("20 Module Mocks a month, at the real exam length");
    expect(words(1)).toContain("An estimated Band Score on every Module Mock");
    expect(words(2)).toContain(
      "Why each answer is right, under every Reading and Listening question",
    );
    expect(words(2)).toContain(
      "Writing: what went wrong or could have been better in your answer, under each Criterion",
    );
  });

  it("marks Full Mocks as coming soon", async () => {
    await setTiers((tier) => ({ ...tier, allowance: { ...tier.allowance, full: 2 } }));
    const page = await tiersPage(database().db, randomUUID(), NOW);
    expect(page.tiers[1]?.includes).toContainEqual({
      text: "2 Full Mocks a month",
      comingSoon: true,
    });
  });

  it("changes when an Admin changes a Tier's name, allowance or price (ADR 0003)", async () => {
    await setTiers((tier, rank) => ({
      ...tier,
      name: ["Free", "Silver", "Gold"][rank] ?? tier.name,
      price: rank === 2 ? 4000 : tier.price,
      allowance: { ...tier.allowance, express: rank === 0 ? 1 : tier.allowance.express },
    }));
    const page = await tiersPage(database().db, randomUUID(), NOW);
    expect(page.tiers.map((tier) => tier.name)).toEqual(["Free", "Silver", "Gold"]);
    expect(page.tiers[0]?.includes[0]?.text).toBe("1 Express Mock a month");
    expect(page.offers).toContainEqual({ kind: "new", rank: 2, amount: 4000 });
  });

  it("on Basic: no cover and a request for each paid Tier (story 151)", async () => {
    const page = await tiersPage(database().db, randomUUID(), NOW);
    expect(page.current).toEqual({ rank: 0, trial: false, cover: null });
    expect(page.offers.map((offer) => [offer.kind, offer.rank])).toEqual([
      ["new", 1],
      ["new", 2],
    ]);
  });

  it("on a Trial: the Trial's Tier with its days left, and both requests (story 28)", async () => {
    const studentId = randomUUID();
    await recordTrial(database().db, {
      ...{ studentId, tierRank: 1, startsAt: days(-1), endsAt: days(2) },
    });
    const page = await tiersPage(database().db, studentId, NOW);
    expect(page.current).toEqual({
      rank: 1,
      trial: true,
      cover: { startsAt: days(-1), endsAt: days(2), daysLeft: 2, daysTotal: 3, daysUsed: 1 },
    });
    expect(page.offers.map((offer) => offer.kind)).toEqual(["new", "new"]);
  });

  it("on Plus: the countdown and the upgrade at the difference, keeping the end (story 152)", async () => {
    const studentId = await onPlan(1, -10, 20);
    const page = await tiersPage(database().db, studentId, NOW);
    expect(page.current.cover).toEqual({
      startsAt: days(-10),
      endsAt: days(20),
      daysLeft: 20,
      daysTotal: 30,
      daysUsed: 10,
    });
    expect(page.offers).toEqual([
      {
        kind: "upgrade",
        rank: 2,
        amount: 1000,
        sum: { higher: 2500, lower: 1500 },
        keepsEnd: days(20),
      },
    ]);
  });

  it("on Max: the countdown only (story 153)", async () => {
    const page = await tiersPage(database().db, await onPlan(2, -10, 20), NOW);
    expect(page.current).toMatchObject({ rank: 2, trial: false });
    expect(page.offers).toEqual([]);
  });

  it.each([
    [8, []],
    [7, [["renewal", 2]]],
    [1, [["renewal", 2]]],
  ])("on Max with %i days left: %j (story 154)", async (left, offers) => {
    const page = await tiersPage(database().db, await onPlan(2, -10, left), NOW);
    expect(page.offers.map((offer) => [offer.kind, offer.rank])).toEqual(offers);
  });

  it("does not offer Renew again once the next Premium Period is waiting", async () => {
    const studentId = await onPlan(2, -25, 5);
    await recordPremiumPeriod(database().db, {
      ...{ studentId, tierRank: 2, startsAt: days(5), endsAt: days(35) },
      createdBy: ADMIN.id,
    });
    expect((await tiersPage(database().db, studentId, NOW)).offers).toEqual([]);
  });
});

describe("the terms of a Premium Request (stories 151, 154 and 156)", () => {
  it("on Basic: a new request at the chosen Tier's price, and no upgrade", async () => {
    const studentId = randomUUID();
    expect(await requestTerms(database().db, studentId, "1", NOW)).toEqual({
      kind: "new",
      tierRank: 1,
      amount: 1500,
      tierName: "Plus",
    });
    expect(await requestTerms(database().db, studentId, "upgrade", NOW)).toBeNull();
  });

  it("on Plus: the upgrade at the difference; Plus itself only as a renewal near the end", async () => {
    const plus = await onPlan(1, -10, 20);
    expect(await requestTerms(database().db, plus, "upgrade", NOW)).toEqual({
      kind: "upgrade",
      tierRank: 2,
      amount: 1000,
      tierName: "Max",
    });
    expect(await requestTerms(database().db, plus, "1", NOW)).toBeNull();
    expect(await requestTerms(database().db, plus, "2", NOW)).toBeNull();
    const ending = await onPlan(1, -25, 5);
    expect(await requestTerms(database().db, ending, "1", NOW)).toEqual({
      kind: "renewal",
      tierRank: 1,
      amount: 1500,
      tierName: "Plus",
    });
  });

  it("follows a price changed in Settings", async () => {
    const plus = await onPlan(1, -10, 20);
    await setTiers((tier, rank) => ({ ...tier, price: rank === 2 ? 3000 : tier.price }));
    expect((await requestTerms(database().db, plus, "upgrade", NOW))?.amount).toBe(1500);
  });
});
