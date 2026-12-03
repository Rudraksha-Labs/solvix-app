import { randomUUID } from "node:crypto";

import { freshTestDatabase } from "@tests/support/database";

import { recordPremiumPeriod, recordTrial, tierAt } from "./index";

const database = freshTestDatabase();

const ADMIN = randomUUID();
const DAY = 24 * 60 * 60 * 1000;
const NOW = new Date("2026-12-10T06:00:00Z");
const days = (n: number): Date => new Date(NOW.getTime() + n * DAY);

describe("a Student's Tier at a moment (spec, Data: Premium Period)", () => {
  it("is Basic, not a Trial and with no end, when nothing covers the moment", async () => {
    expect(await tierAt(database().db, randomUUID(), NOW)).toEqual({
      rank: 0,
      trial: false,
      endsAt: null,
    });
  });

  it("is the Premium Period's Tier from its start up to, not at, its end", async () => {
    const { db } = database();
    const studentId = randomUUID();
    const period = { studentId, tierRank: 2, startsAt: days(-3), endsAt: days(27) } as const;
    await recordPremiumPeriod(db, { ...period, createdBy: ADMIN });
    expect(await tierAt(db, studentId, days(-3))).toEqual({
      rank: 2,
      trial: false,
      endsAt: days(27),
    });
    expect((await tierAt(db, studentId, days(-4))).rank).toBe(0);
    expect((await tierAt(db, studentId, days(27))).rank).toBe(0);
  });

  it("is the Trial's Tier, marked as a Trial, when only a Trial covers it", async () => {
    const { db } = database();
    const studentId = randomUUID();
    await recordTrial(db, { studentId, tierRank: 1, startsAt: days(-1), endsAt: days(2) });
    expect(await tierAt(db, studentId, NOW)).toEqual({ rank: 1, trial: true, endsAt: days(2) });
    expect(await tierAt(db, studentId, days(2))).toEqual({ rank: 0, trial: false, endsAt: null });
  });

  it("prefers a Premium Period to a Trial covering the same moment", async () => {
    const { db } = database();
    const studentId = randomUUID();
    await recordTrial(db, { studentId, tierRank: 2, startsAt: days(-1), endsAt: days(2) });
    const period = {
      studentId,
      tierRank: 1,
      startsAt: NOW,
      endsAt: days(30),
      createdBy: ADMIN,
    } as const;
    await recordPremiumPeriod(db, period);
    expect(await tierAt(db, studentId, NOW)).toEqual({ rank: 1, trial: false, endsAt: days(30) });
  });

  it("ends a Premium Period or a Trial at the moment it was ended early", async () => {
    const { db } = database();
    const studentId = randomUUID();
    const early = { endedEarlyAt: days(1), endedEarlyReason: "Asked to stop" };
    await recordPremiumPeriod(db, {
      ...{ studentId, tierRank: 2, startsAt: days(-1), endsAt: days(30), createdBy: ADMIN },
      ...early,
    });
    await recordTrial(db, {
      studentId,
      tierRank: 1,
      startsAt: days(-1),
      endsAt: days(2),
      ...early,
    });
    expect(await tierAt(db, studentId, NOW)).toEqual({ rank: 2, trial: false, endsAt: days(1) });
    expect((await tierAt(db, studentId, days(1))).rank).toBe(0);
  });

  it("answers the later of two Premium Periods meeting at a renewal", async () => {
    const { db } = database();
    const studentId = randomUUID();
    const first = {
      studentId,
      tierRank: 1,
      startsAt: days(-30),
      endsAt: NOW,
      createdBy: ADMIN,
    } as const;
    await recordPremiumPeriod(db, first);
    await recordPremiumPeriod(db, { ...first, tierRank: 2, startsAt: NOW, endsAt: days(30) });
    expect(await tierAt(db, studentId, NOW)).toEqual({ rank: 2, trial: false, endsAt: days(30) });
  });

  it("never answers another Student's Premium", async () => {
    const { db } = database();
    const period = { tierRank: 2, startsAt: days(-1), endsAt: days(9), createdBy: ADMIN } as const;
    await recordPremiumPeriod(db, { ...period, studentId: randomUUID() });
    expect((await tierAt(db, randomUUID(), NOW)).rank).toBe(0);
  });

  it("keeps one Trial a Student, and never one that ends before it starts", async () => {
    const { db } = database();
    const studentId = randomUUID();
    const trial = { studentId, tierRank: 1, startsAt: days(-1), endsAt: days(2) } as const;
    await recordTrial(db, trial);
    await expect(recordTrial(db, trial)).rejects.toThrow();
    await expect(
      recordPremiumPeriod(db, {
        ...trial,
        studentId: randomUUID(),
        endsAt: days(-2),
        createdBy: ADMIN,
      }),
    ).rejects.toThrow();
  });
});
