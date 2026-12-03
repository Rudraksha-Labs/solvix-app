import { randomUUID } from "node:crypto";

import { freshTestDatabase } from "@tests/support/database";

import {
  noticeEndedTrials,
  recordPremiumPeriod,
  recordTrial,
  recordTrialEndSeen,
  standingsOf,
  startTrial,
  studentTrial,
  tierAt,
  trialEligibility,
  trialsFromLinks,
} from "./index";

/**
 * Ticket 15: the Trial an approved Consultancy Link gives (stories 26, 29, 31 and 58), through the
 * Premium module's public interface against a real PostgreSQL database.
 */

const database = freshTestDatabase();

const ADMIN = randomUUID();
const DAY = 24 * 60 * 60 * 1000;
const NOW = new Date("2026-12-10T06:00:00Z");
const days = (n: number): Date => new Date(NOW.getTime() + n * DAY);

function start(studentId: string, at = NOW, linkId: string = randomUUID()) {
  return database().db.transaction((tx) =>
    startTrial(tx, { studentId, tierRank: 1, days: 3, at, consultancyLinkId: linkId }),
  );
}

async function paying(studentId: string, from = days(-5), to = days(25)): Promise<void> {
  const period = { studentId, tierRank: 2, startsAt: from, endsAt: to, createdBy: ADMIN } as const;
  await recordPremiumPeriod(database().db, period);
}

describe("who may have a Trial (story 31)", () => {
  it("is a Student on Basic who has never had one", async () => {
    expect(await trialEligibility(database().db, randomUUID(), NOW)).toEqual({ eligible: true });
  });

  it("is not a Student with a running Premium Period", async () => {
    const studentId = randomUUID();
    await paying(studentId);
    expect(await trialEligibility(database().db, studentId, NOW)).toEqual({
      eligible: false,
      why: "paying",
    });
  });

  it("is a Student whose Premium Period has ended and who never had a Trial", async () => {
    const studentId = randomUUID();
    await paying(studentId, days(-40), days(-10));
    expect(await trialEligibility(database().db, studentId, NOW)).toEqual({ eligible: true });
  });

  it("is not a Student who has had a Trial, even one long over", async () => {
    const studentId = randomUUID();
    await recordTrial(database().db, {
      studentId,
      tierRank: 1,
      startsAt: days(-90),
      endsAt: days(-87),
    });
    expect(await trialEligibility(database().db, studentId, NOW)).toEqual({
      eligible: false,
      why: "had",
    });
  });

  it("refuses a malformed id as having had one, so nothing is started", async () => {
    expect(await trialEligibility(database().db, "not-an-id", NOW)).toEqual({
      eligible: false,
      why: "had",
    });
  });
});

describe("starting a Trial (story 26)", () => {
  it("starts now for the days given, and the Student is on its Tier, marked as a Trial", async () => {
    const studentId = randomUUID();
    expect(await start(studentId)).toEqual({ ok: true, startsAt: NOW, endsAt: days(3) });
    expect(await tierAt(database().db, studentId, days(1))).toEqual({
      rank: 1,
      trial: true,
      endsAt: days(3),
    });
    expect((await tierAt(database().db, studentId, days(3))).rank).toBe(0);
  });

  it("keeps the Consultancy Link it came from", async () => {
    const studentId = randomUUID();
    const linkId = randomUUID();
    await start(studentId, NOW, linkId);
    const found = await trialsFromLinks(database().db, [linkId, randomUUID(), "bad"]);
    expect([...found.entries()]).toEqual([
      [linkId, { tierRank: 1, startsAt: NOW, endsAt: days(3) }],
    ]);
  });

  it("starts none for a Student who has had one (at most one ever, kept by the database)", async () => {
    const studentId = randomUUID();
    await start(studentId);
    expect(await start(studentId, days(10))).toEqual({ ok: false, why: "had" });
    const { db } = database();
    await expect(
      recordTrial(db, { studentId, tierRank: 2, startsAt: days(20), endsAt: days(23) }),
    ).rejects.toThrow();
  });

  it("starts none for a paying Student", async () => {
    const studentId = randomUUID();
    await paying(studentId);
    expect(await start(studentId)).toEqual({ ok: false, why: "paying" });
    expect(await studentTrial(database().db, studentId, NOW)).toBeNull();
  });

  it("refuses days out of the Settings' range and a free Tier, starting nothing", async () => {
    const studentId = randomUUID();
    const { db } = database();
    const bad = [
      { days: 0, tierRank: 1 },
      { days: 31, tierRank: 1 },
      { days: 1.5, tierRank: 1 },
      { days: 3, tierRank: 0 },
    ] as const;
    for (const terms of bad) {
      const input = { studentId, at: NOW, consultancyLinkId: randomUUID(), ...terms };
      expect(await db.transaction((tx) => startTrial(tx, input))).toEqual({
        ok: false,
        why: "invalid",
      });
    }
    expect(await studentTrial(db, studentId, NOW)).toBeNull();
  });
});

describe("a Student's Trial as it stands", () => {
  it("is none before one starts", async () => {
    expect(await studentTrial(database().db, randomUUID(), NOW)).toBeNull();
  });

  it("runs from its start to its end, with its days", async () => {
    const studentId = randomUUID();
    await start(studentId);
    expect(await studentTrial(database().db, studentId, days(1))).toEqual({
      tierRank: 1,
      startsAt: NOW,
      endsAt: days(3),
      days: 3,
      state: "running",
      endNewsDue: false,
    });
  });

  it("has ended once its end has passed; the end is news until seen (story 29)", async () => {
    const studentId = randomUUID();
    const { db } = database();
    await start(studentId);
    expect(await studentTrial(db, studentId, days(3))).toMatchObject({
      state: "ended",
      endNewsDue: true,
    });
    expect(await recordTrialEndSeen(db, studentId, days(4))).toBe(true);
    expect(await studentTrial(db, studentId, days(4))).toMatchObject({
      state: "ended",
      endNewsDue: false,
    });
    expect(await recordTrialEndSeen(db, studentId, days(5))).toBe(false);
  });

  it("is no news when the Student pays after it, or it was ended early", async () => {
    const { db } = database();
    const later = randomUUID();
    await start(later);
    await paying(later, days(4), days(34));
    expect(await studentTrial(db, later, days(5))).toMatchObject({ endNewsDue: false });
    const early = randomUUID();
    await recordTrial(db, {
      studentId: early,
      tierRank: 1,
      startsAt: NOW,
      endsAt: days(3),
      endedEarlyAt: days(1),
      endedEarlyReason: "Premium was turned on",
    });
    expect(await studentTrial(db, early, days(2))).toMatchObject({
      endsAt: days(1),
      state: "ended",
      endNewsDue: false,
    });
  });

  it("does not record the end as seen while the Trial still runs", async () => {
    const studentId = randomUUID();
    await start(studentId);
    expect(await recordTrialEndSeen(database().db, studentId, days(1))).toBe(false);
    expect(await studentTrial(database().db, studentId, days(3))).toMatchObject({
      endNewsDue: true,
    });
  });
});

describe("the daily end of Trials (spec, Tiers, Premium and the Trial)", () => {
  it("answers each Trial that has run out once, and never one still running", async () => {
    const { db } = database();
    const over = randomUUID();
    const running = randomUUID();
    await start(over, days(-4));
    await start(running, days(-1));
    const first = await noticeEndedTrials(db, NOW);
    expect(first.filter((t) => t.studentId === over)).toEqual([
      expect.objectContaining({ studentId: over, tierRank: 1, days: 3 }),
    ]);
    expect(first.some((t) => t.studentId === running)).toBe(false);
    expect((await noticeEndedTrials(db, NOW)).some((t) => t.studentId === over)).toBe(false);
  });

  it("leaves out a Trial ended early (Premium was turned on)", async () => {
    const { db } = database();
    const studentId = randomUUID();
    await recordTrial(db, {
      studentId,
      tierRank: 1,
      startsAt: days(-4),
      endsAt: days(-1),
      endedEarlyAt: days(-2),
      endedEarlyReason: "Premium was turned on",
    });
    expect((await noticeEndedTrials(db, NOW)).some((t) => t.studentId === studentId)).toBe(false);
  });
});

describe("standings of many Students (story 196)", () => {
  it("says who is on a Trial and who is paying at the moment", async () => {
    const [onTrial, payer, basic, over] = [randomUUID(), randomUUID(), randomUUID(), randomUUID()];
    await start(onTrial, days(-1));
    await paying(payer);
    await start(over, days(-10));
    const found = await standingsOf(database().db, [onTrial, payer, basic, over, "bad"], NOW);
    expect([...found.onTrial]).toEqual([onTrial]);
    expect([...found.paying]).toEqual([payer]);
    expect(await standingsOf(database().db, [], NOW)).toEqual({
      onTrial: new Set(),
      paying: new Set(),
    });
  });
});
