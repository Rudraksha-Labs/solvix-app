import { randomUUID } from "node:crypto";

import { adminActionsAbout } from "@/lib/admin-actions";
import { recordPremiumPeriod, recordTrial } from "@/modules/premium";
import { changeSetting, readSetting } from "@/modules/settings";
import { freshTestDatabase } from "@tests/support/database";
import { HOSTILE_STRINGS } from "@tests/support/hostile-input";

import {
  grantExtraMocks,
  mayStart,
  monthlyAllowance,
  resultFeatureComesWith,
  studentTier,
  trialTerms,
  useAllowance,
} from "./index";

const database = freshTestDatabase();

const ADMIN = { id: randomUUID(), name: "Bikash Admin" };
const DAY = 24 * 60 * 60 * 1000;
/** 10 December 2026, 11:45 in Kathmandu. */
const NOW = new Date("2026-12-10T06:00:00Z");
const days = (n: number): Date => new Date(NOW.getTime() + n * DAY);
/** The first moment of January 2027 in Nepal time, and the last of December. */
const JANUARY = new Date("2026-12-31T18:15:00Z");
const LAST_OF_DECEMBER = new Date("2026-12-31T18:14:59Z");

async function onPlus(studentId: string): Promise<void> {
  const period = { studentId, tierRank: 1, startsAt: days(-5), endsAt: days(25) } as const;
  await recordPremiumPeriod(database().db, { ...period, createdBy: ADMIN.id });
}

async function startMany(studentId: string, kind: "express" | "module", count: number, at = NOW) {
  const { db } = database();
  for (let i = 0; i < count; i += 1) {
    const used = await db.transaction((tx) =>
      useAllowance(tx, { studentId, kind, at, attemptId: randomUUID() }),
    );
    expect(used.ok).toBe(true);
  }
}

async function setExpress(rank: 0 | 1 | 2, express: number): Promise<void> {
  const { db } = database();
  const tiers = await readSetting(db, "tiers");
  const value = tiers.map((tier, index) =>
    index === rank ? { ...tier, allowance: { ...tier.allowance, express } } : tier,
  );
  expect((await changeSetting(db, { key: "tiers", value, admin: ADMIN })).ok).toBe(true);
}

describe("the Tier a Student is on (story 43)", () => {
  it("is the free Tier, named by the Settings, with nothing running", async () => {
    expect(await studentTier(database().db, randomUUID(), NOW)).toEqual({
      rank: 0,
      name: "Basic",
      trial: false,
      endsAt: null,
      description: "",
    });
  });

  it("is the Premium Period's Tier, with its end", async () => {
    const studentId = randomUUID();
    await onPlus(studentId);
    expect(await studentTier(database().db, studentId, NOW)).toMatchObject({
      rank: 1,
      name: "Plus",
      trial: false,
      endsAt: days(25),
    });
  });

  it("is the Trial's Tier marked as a Trial, then Basic again when it ends (story 58)", async () => {
    const { db } = database();
    const studentId = randomUUID();
    await recordTrial(db, { studentId, tierRank: 1, startsAt: days(-1), endsAt: days(2) });
    expect(await studentTier(db, studentId, NOW)).toMatchObject({ rank: 1, trial: true });
    expect(await studentTier(db, studentId, days(2))).toMatchObject({ rank: 0, trial: false });
  });

  it("follows a renamed Tier at once (story 240)", async () => {
    const { db } = database();
    const [basic, ...paid] = await readSetting(db, "tiers");
    const value = [{ ...basic, name: "Starter", description: "Try it" }, ...paid];
    expect((await changeSetting(db, { key: "tiers", value, admin: ADMIN })).ok).toBe(true);
    expect(await studentTier(db, randomUUID(), NOW)).toMatchObject({
      name: "Starter",
      description: "Try it",
    });
    value[0] = basic;
    await changeSetting(db, { key: "tiers", value, admin: ADMIN });
  });
});

describe("what is left this month (stories 34, 52 to 57)", () => {
  it("is the Tier's allowance of each kind, and when the count starts again", async () => {
    const allowance = await monthlyAllowance(database().db, randomUUID(), NOW);
    expect(allowance.restartsAt).toEqual(JANUARY);
    expect(allowance.kinds).toEqual([
      { kind: "express", total: 8, used: 0, left: 8, extra: 0, comesWith: null },
      { kind: "module", total: 0, used: 0, left: 0, extra: 0, comesWith: "Plus" },
      { kind: "full", total: 0, used: 0, left: 0, extra: 0, comesWith: "Plus" },
    ]);
  });

  it("counts each mock when it is started, and starts again on the first in Nepal time", async () => {
    const { db } = database();
    const studentId = randomUUID();
    await startMany(studentId, "express", 2, LAST_OF_DECEMBER);
    expect((await monthlyAllowance(db, studentId, LAST_OF_DECEMBER)).kinds[0]).toMatchObject({
      used: 2,
      left: 6,
    });
    const january = await monthlyAllowance(db, studentId, JANUARY);
    expect(january.kinds[0]).toMatchObject({ used: 0, left: 8 });
    expect(january.restartsAt).toEqual(new Date("2027-01-31T18:15:00Z"));
  });

  it("gives the Trial Tier's allowance during a Trial", async () => {
    const { db } = database();
    const studentId = randomUUID();
    await recordTrial(db, { studentId, tierRank: 1, startsAt: days(-1), endsAt: days(2) });
    const { kinds } = await monthlyAllowance(db, studentId, NOW);
    expect(kinds.map((line) => line.total)).toEqual([40, 20, 5]);
  });

  it("changes at once when an Admin changes the Tier's allowance in Settings (story 57)", async () => {
    const { db } = database();
    const studentId = randomUUID();
    await startMany(studentId, "express", 3);
    await setExpress(0, 5);
    expect((await monthlyAllowance(db, studentId, NOW)).kinds[0]).toMatchObject({
      total: 5,
      left: 2,
    });
    await setExpress(0, 0);
    expect((await monthlyAllowance(db, studentId, NOW)).kinds[0]).toMatchObject({
      total: 0,
      left: 0,
    });
    expect(await mayStart(db, { studentId, kind: "express", at: NOW })).toEqual({
      ok: false,
      reason: "not-on-tier",
      comesWith: "Plus",
    });
    await setExpress(0, 8);
  });

  it("never shows another Student's mocks", async () => {
    const { db } = database();
    await startMany(randomUUID(), "express", 4);
    expect((await monthlyAllowance(db, randomUUID(), NOW)).kinds[0]?.used).toBe(0);
  });
});

describe("may this Student start a mock, and the entitlement copied when they do (stories 52, 53, 56)", () => {
  it("allows a Basic Student an Express Mock, whose Result is the same on every Tier", async () => {
    expect(
      await mayStart(database().db, { studentId: randomUUID(), kind: "express", at: NOW }),
    ).toEqual({
      ok: true,
      left: 8,
      copy: {
        kind: "express",
        tierRank: 0,
        trial: false,
        result: { bandScore: false, explanations: false, writingMarking: "none" },
      },
    });
  });

  it("refuses a Basic Student a Module Mock, naming the Tier that includes it (story 67)", async () => {
    expect(
      await mayStart(database().db, { studentId: randomUUID(), kind: "module", at: NOW }),
    ).toEqual({ ok: false, reason: "not-on-tier", comesWith: "Plus" });
  });

  it("copies the Tier's Result features for a Module Mock on Plus, Max and a Trial", async () => {
    const { db } = database();
    const plus = randomUUID();
    await onPlus(plus);
    expect(await mayStart(db, { studentId: plus, kind: "module", at: NOW })).toMatchObject({
      ok: true,
      left: 20,
      copy: { tierRank: 1, trial: false, result: { bandScore: true, writingMarking: "bands" } },
    });
    const max = randomUUID();
    const period = { studentId: max, tierRank: 2, startsAt: days(-1), endsAt: days(9) } as const;
    await recordPremiumPeriod(db, { ...period, createdBy: ADMIN.id });
    expect(await mayStart(db, { studentId: max, kind: "module", at: NOW })).toMatchObject({
      copy: { tierRank: 2, result: { explanations: true, writingMarking: "detailed" } },
    });
    const trial = randomUUID();
    await recordTrial(db, { studentId: trial, tierRank: 1, startsAt: days(-1), endsAt: days(2) });
    expect(await mayStart(db, { studentId: trial, kind: "module", at: NOW })).toMatchObject({
      copy: { tierRank: 1, trial: true },
    });
  });

  it("refuses once the allowance is used, saying when it starts again and offering Premium on Basic", async () => {
    const { db } = database();
    const studentId = randomUUID();
    await startMany(studentId, "express", 8);
    const refused = { ok: false, reason: "none-left", restartsAt: JANUARY };
    expect(await mayStart(db, { studentId, kind: "express", at: NOW })).toEqual({
      ...refused,
      offerPremium: true,
    });
    const used = await db.transaction((tx) =>
      useAllowance(tx, { studentId, kind: "express", at: NOW, attemptId: randomUUID() }),
    );
    expect(used).toEqual({ ...refused, offerPremium: true });
    expect((await monthlyAllowance(db, studentId, NOW)).kinds[0]?.used).toBe(8);
  });

  it("offers no Premium to a Student on the higher paid Tier who has used it all", async () => {
    const { db } = database();
    const studentId = randomUUID();
    const period = { studentId, tierRank: 2, startsAt: days(-1), endsAt: days(9) } as const;
    await recordPremiumPeriod(db, { ...period, createdBy: ADMIN.id });
    await setExpress(2, 1);
    await startMany(studentId, "express", 1);
    expect(await mayStart(db, { studentId, kind: "express", at: NOW })).toMatchObject({
      reason: "none-left",
      offerPremium: false,
    });
    await setExpress(2, 60);
  });

  it("uses the last mock only once when two starts arrive together", async () => {
    const { db } = database();
    const studentId = randomUUID();
    await startMany(studentId, "express", 7);
    const start = () =>
      db.transaction((tx) =>
        useAllowance(tx, { studentId, kind: "express", at: NOW, attemptId: randomUUID() }),
      );
    const answers = await Promise.all([start(), start(), start()]);
    expect(answers.filter((answer) => answer.ok)).toHaveLength(1);
    expect((await monthlyAllowance(db, studentId, NOW)).kinds[0]).toMatchObject({ left: 0 });
  });

  it("counts an Attempt only once", async () => {
    const { db } = database();
    const studentId = randomUUID();
    const attemptId = randomUUID();
    const use = { studentId, kind: "express", at: NOW, attemptId } as const;
    await db.transaction((tx) => useAllowance(tx, use));
    await expect(db.transaction((tx) => useAllowance(tx, use))).rejects.toThrow();
    expect((await monthlyAllowance(db, studentId, NOW)).kinds[0]?.used).toBe(1);
  });
});

describe("extra mocks an Admin gives for a month (spec, Data: Allowance grant)", () => {
  const grant = (studentId: string, input: unknown, at = NOW) =>
    grantExtraMocks(database().db, { studentId, admin: ADMIN, input, at });

  it("adds them to this month only, with the Admin's action recorded", async () => {
    const { db } = database();
    const studentId = randomUUID();
    const input = { kind: "module", amount: 2, reason: "The recording failed twice" };
    expect(await grant(studentId, input)).toEqual({ ok: true });
    expect((await monthlyAllowance(db, studentId, NOW)).kinds[1]).toEqual({
      kind: "module",
      total: 2,
      used: 0,
      left: 2,
      extra: 2,
      comesWith: null,
    });
    expect((await mayStart(db, { studentId, kind: "module", at: NOW })).ok).toBe(true);
    expect((await monthlyAllowance(db, studentId, JANUARY)).kinds[1]?.total).toBe(0);
    const [action] = await adminActionsAbout(db, "student", studentId);
    expect(action).toMatchObject({
      adminId: ADMIN.id,
      what: "gave 2 extra Module Mocks for 2026-12",
      reason: "The recording failed twice",
    });
  });

  it.each([
    { what: "a wrong type", input: { kind: "module", amount: "two", reason: "Because" } },
    { what: "no amount", input: { kind: "module", reason: "Because" } },
    { what: "no reason", input: { kind: "module", amount: 1 } },
    { what: "an unknown kind", input: { kind: "speaking", amount: 1, reason: "Because" } },
    { what: "an unknown field", input: { kind: "module", amount: 1, reason: "Because", x: 1 } },
    { what: "nought", input: { kind: "module", amount: 0, reason: "Because" } },
    { what: "a part of one", input: { kind: "module", amount: 1.5, reason: "Because" } },
    { what: "too many", input: { kind: "module", amount: 101, reason: "Because" } },
    { what: "an over-long reason", input: { kind: "module", amount: 1, reason: "a".repeat(501) } },
    { what: "markup in the reason", input: { kind: "module", amount: 1, reason: "<b>hi</b>" } },
    { what: "nothing at all", input: null },
  ])("refuses $what and stores nothing", async ({ input }) => {
    const studentId = randomUUID();
    const answer = await grant(studentId, input);
    expect(answer.ok).toBe(false);
    expect((await monthlyAllowance(database().db, studentId, NOW)).kinds[1]?.total).toBe(0);
  });

  it("keeps an injection-shaped reason without markup as plain data", async () => {
    const studentId = randomUUID();
    const plain = HOSTILE_STRINGS.filter((text) => !/[<>]/.test(text) && text.length <= 500);
    for (const reason of plain) {
      expect(await grant(studentId, { kind: "express", amount: 1, reason })).toEqual({ ok: true });
    }
    const actions = await adminActionsAbout(database().db, "student", studentId);
    expect(actions.map((action) => action.reason)).toEqual(plain.map((text) => text.trim()));
  });
});

describe("the Trial an approved Consultancy Link gives (story 239)", () => {
  it("is the Trial Tier's name and days from Settings", async () => {
    expect(await trialTerms(database().db)).toEqual({
      tierName: "Plus",
      tierRank: 1,
      days: 3,
    });
  });
});

describe("which Tier a locked Result feature comes with (ticket 23, story 136)", () => {
  it("names the Tiers that come with Writing Marking and its details, by the Settings (ticket 31)", async () => {
    const { db } = database();
    expect(await resultFeatureComesWith(db, "writingMarking")).toBe("Plus");
    expect(await resultFeatureComesWith(db, "writingDetails")).toBe("Max");
    const was = await readSetting(db, "tiers");
    const tiers = structuredClone(was);
    tiers[1].result.writingMarking = "detailed";
    expect((await changeSetting(db, { key: "tiers", value: tiers, admin: ADMIN })).ok).toBe(true);
    expect(await resultFeatureComesWith(db, "writingDetails")).toBe("Plus");
    await changeSetting(db, { key: "tiers", value: was, admin: ADMIN });
  });

  it("names the first Tier whose Result includes it, by the Settings now", async () => {
    const { db } = database();
    expect(await resultFeatureComesWith(db, "bandScore")).toBe("Plus");
    expect(await resultFeatureComesWith(db, "explanations")).toBe("Max");
    const tiers = structuredClone(await readSetting(db, "tiers"));
    tiers[2].name = "Max Pro";
    tiers[1].result.explanations = true;
    expect((await changeSetting(db, { key: "tiers", value: tiers, admin: ADMIN })).ok).toBe(true);
    expect(await resultFeatureComesWith(db, "explanations")).toBe("Plus");
    tiers[1].result.explanations = false;
    tiers[2].result.explanations = false;
    expect((await changeSetting(db, { key: "tiers", value: tiers, admin: ADMIN })).ok).toBe(true);
    expect(await resultFeatureComesWith(db, "explanations")).toBeNull();
  });
});
