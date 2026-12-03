import { randomUUID } from "node:crypto";

import { recordPremiumPeriod, recordTrialEndSeen, startTrial } from "@/modules/premium";
import { changeSetting, readSetting } from "@/modules/settings";
import { freshTestDatabase } from "@tests/support/database";

import { mayStart, tierGives, tierNames, trialView } from "./index";

/**
 * Ticket 15: what a Trial gives and how it stands, as Home and Settings show it (stories 27, 29
 * and 53), read from Settings through Entitlements (ADR 0003).
 */

const database = freshTestDatabase();

const ADMIN = { id: randomUUID(), name: "Bikash Admin" };
const DAY = 24 * 60 * 60 * 1000;
/** 10 December 2026, 11:45 in Kathmandu. */
const NOW = new Date("2026-12-10T06:00:00Z");
const days = (n: number): Date => new Date(NOW.getTime() + n * DAY);

async function trialFor(studentId: string, at = NOW): Promise<void> {
  const started = await database().db.transaction((tx) =>
    startTrial(tx, { studentId, tierRank: 1, days: 3, at, consultancyLinkId: randomUUID() }),
  );
  expect(started.ok).toBe(true);
}

describe("the Tiers' names (story 240)", () => {
  it("are read from Settings by rank, so a rename shows at once", async () => {
    const { db } = database();
    expect(await tierNames(db)).toEqual(["Basic", "Plus", "Max"]);
    const tiers = await readSetting(db, "tiers");
    const value = tiers.map((tier, rank) => (rank === 1 ? { ...tier, name: "Silver" } : tier));
    expect((await changeSetting(db, { key: "tiers", value, admin: ADMIN })).ok).toBe(true);
    expect(await tierNames(db)).toEqual(["Basic", "Silver", "Max"]);
    const back = tiers.map((tier) => tier);
    expect((await changeSetting(db, { key: "tiers", value: back, admin: ADMIN })).ok).toBe(true);
  });
});

describe("what a Tier gives, in words (story 27)", () => {
  it("names Module Mocks with their allowance and each Result feature the Tier has", async () => {
    const tiers = await readSetting(database().db, "tiers");
    expect(tierGives(tiers[1])).toEqual([
      "20 Module Mocks this month, at the real exam length",
      "An estimated Band Score on every Module Mock",
      "A Band Score for each Writing Criterion",
    ]);
    expect(tierGives(tiers[2])).toEqual([
      "30 Module Mocks this month, at the real exam length",
      "An estimated Band Score on every Module Mock",
      "Why each answer is right",
      "What went wrong in your Writing",
    ]);
    expect(tierGives(tiers[0])).toEqual([]);
  });

  it("says one Module Mock in the singular", async () => {
    const tiers = await readSetting(database().db, "tiers");
    const one = { ...tiers[1], allowance: { ...tiers[1].allowance, module: 1 } };
    expect(tierGives(one)[0]).toBe("1 Module Mock this month, at the real exam length");
  });
});

describe("a Student's Trial as Home shows it (story 27)", () => {
  it("is nothing for a Student who never had one", async () => {
    expect(await trialView(database().db, randomUUID(), NOW)).toBeNull();
  });

  it("while it runs: its Tier, days left on the calendar, its end and what it gives", async () => {
    const studentId = randomUUID();
    await trialFor(studentId);
    expect(await trialView(database().db, studentId, NOW)).toEqual({
      state: "running",
      tierName: "Plus",
      rank: 1,
      days: 3,
      daysLeft: 3,
      endsAt: days(3),
      gives: [
        "20 Module Mocks this month, at the real exam length",
        "An estimated Band Score on every Module Mock",
        "A Band Score for each Writing Criterion",
      ],
    });
  });

  it("has no days left on its last day, which ends today", async () => {
    const studentId = randomUUID();
    await trialFor(studentId);
    expect(await trialView(database().db, studentId, days(2.9))).toMatchObject({
      state: "running",
      daysLeft: 0,
    });
  });

  it("once over, is the news that it ended until seen, then nothing", async () => {
    const studentId = randomUUID();
    const { db } = database();
    await trialFor(studentId);
    expect(await trialView(db, studentId, days(4))).toMatchObject({
      state: "ended",
      tierName: "Plus",
      days: 3,
    });
    await recordTrialEndSeen(db, studentId, days(4));
    expect(await trialView(db, studentId, days(4))).toBeNull();
  });

  it("is nothing during a Premium Period that covers the Trial", async () => {
    const studentId = randomUUID();
    const { db } = database();
    await trialFor(studentId);
    const period = { studentId, tierRank: 2, startsAt: days(1), endsAt: days(31) } as const;
    await recordPremiumPeriod(db, { ...period, createdBy: ADMIN.id });
    expect(await trialView(db, studentId, days(2))).toBeNull();
  });
});

describe("Module Mocks open during a Trial, and lock after it (stories 29, 53 and 58)", () => {
  it("may start a Module Mock on a Trial, with the Trial noted in the copy", async () => {
    const studentId = randomUUID();
    await trialFor(studentId);
    const during = await mayStart(database().db, { studentId, kind: "module", at: days(1) });
    expect(during).toMatchObject({ ok: true, copy: { trial: true, tierRank: 1 } });
    const after = await mayStart(database().db, { studentId, kind: "module", at: days(3) });
    expect(after).toMatchObject({ ok: false, reason: "not-on-tier" });
  });
});
