import { randomUUID } from "node:crypto";

import { freshTestDatabase } from "@tests/support/database";

import { coverCounts, periodsEndingSoon, recordPremiumPeriod, recordTrial } from "./index";

/**
 * Ticket 43 (stories 180 and 181): what the admin Overview reads from Premium. How many Students
 * are paying and how many are on a Trial now, and the Premium Periods that end within the week,
 * soonest first, leaving out one ended early or carried on by a renewal or an upgrade.
 */

const database = freshTestDatabase();
const DAY = 24 * 60 * 60 * 1000;
const NOW = new Date("2026-12-10T06:00:00Z");
const days = (n: number): Date => new Date(NOW.getTime() + n * DAY);
const ADMIN = randomUUID();
const id = (): string => randomUUID();

async function period(studentId: string, tierRank: 1 | 2, from: Date, to: Date, early?: Date) {
  return recordPremiumPeriod(database().db, {
    ...{ studentId, tierRank, startsAt: from, endsAt: to, createdBy: ADMIN },
    ...(early === undefined ? {} : { endedEarlyAt: early, endedEarlyReason: "Refunded" }),
  });
}

async function trial(studentId: string, from: Date, to: Date) {
  return recordTrial(database().db, { studentId, tierRank: 1, startsAt: from, endsAt: to });
}

describe("how many Students are paying and on a Trial now (story 180)", () => {
  it("counts each Student once, a Premium Period winning over a Trial", async () => {
    const [paying, both, onTrial, over, later] = [id(), id(), id(), id(), id()];
    await period(paying, 2, days(-5), days(25));
    await period(both, 1, days(-1), days(29));
    await trial(both, days(-2), days(1));
    await trial(onTrial, days(-1), days(2));
    await period(over, 1, days(-40), days(-10));
    await period(later, 1, days(2), days(32));
    expect(await coverCounts(database().db, NOW)).toEqual({ premium: 2, trial: 1 });
  });

  it("counts none when nobody is covered", async () => {
    expect(await coverCounts(database().db, days(-400))).toEqual({ premium: 0, trial: 0 });
  });
});

describe("Premium Periods ending this week (story 181)", () => {
  it("lists those ending within seven days, soonest first", async () => {
    const [soon, sooner, far, gone] = [id(), id(), id(), id()];
    await period(soon, 2, days(-25), days(6));
    await period(sooner, 1, days(-28), days(2));
    await period(far, 1, days(-20), days(10));
    await period(gone, 1, days(-30), days(-1));
    const mine = (await periodsEndingSoon(database().db, NOW)).filter((item) =>
      [soon, sooner, far, gone].includes(item.studentId),
    );
    expect(mine).toEqual([
      expect.objectContaining({ studentId: sooner, tierRank: 1, endsAt: days(2) }),
      expect.objectContaining({ studentId: soon, tierRank: 2, endsAt: days(6) }),
    ]);
  });

  it("leaves out a period ended early and one a renewal carries on", async () => {
    const [early, renewed] = [id(), id()];
    await period(early, 1, days(-25), days(3), days(-1));
    await period(renewed, 1, days(-25), days(4));
    await period(renewed, 1, days(4), days(34));
    const ending = await periodsEndingSoon(database().db, NOW);
    expect(ending.map((item) => item.studentId)).not.toContain(early);
    expect(ending.map((item) => item.studentId)).not.toContain(renewed);
  });
});
