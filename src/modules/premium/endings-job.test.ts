import { randomUUID } from "node:crypto";

import { listNotifications } from "@/modules/notifications";
import { freshTestDatabase } from "@tests/support/database";
import { memoryLogger } from "@tests/support/memory-logger";

import {
  changePremiumEnd,
  endPremiumEarly,
  PREMIUM_ENDINGS_CRON,
  PREMIUM_ENDINGS_TIME_ZONE,
  premiumEndingsJob,
  recordPremiumPeriod,
  tierAt,
  type PremiumEndingMail,
} from "./index";

/**
 * Ticket 39 (stories 58 and 163; ADR 0008): the job that emails and notifies a Student three days
 * before their Premium Period ends, and emails them once it has ended. The Tier itself is read
 * from the dates; the job only tells. A Premium Period that a renewal or an upgrade carries on is
 * never told as ending.
 */

const database = freshTestDatabase();
const CORRELATION_ID = "3d7a2f1e-4c5d-4e6f-8a9b-1c2d3e4f5a6b";
const envelope = { correlationId: CORRELATION_ID, data: {} };
const DAY = 24 * 60 * 60 * 1000;
const HOUR = 60 * 60 * 1000;
const NOW = new Date("2026-12-10T06:00:00Z");
const days = (n: number): Date => new Date(NOW.getTime() + n * DAY);
const hourAfter = (at: Date): Date => new Date(at.getTime() + HOUR);
const hourBefore = (at: Date): Date => new Date(at.getTime() - HOUR);
const ADMIN = randomUUID();

let mails: PremiumEndingMail[];

beforeEach(() => {
  mails = [];
});

function job(at: Date) {
  return premiumEndingsJob({
    db: database().db,
    now: () => at,
    tierNames: () => Promise.resolve(["Basic", "Plus", "Max"] as const),
    studentEmail: (studentId) => Promise.resolve(`${studentId}@example.com`),
    sendMail: (mail) => {
      mails.push(mail);
      return Promise.resolve();
    },
  });
}

async function run(at: Date) {
  const memory = memoryLogger();
  await job(at).handle(envelope, memory.logger);
  return memory;
}

async function period(studentId: string, tierRank: 1 | 2, from: Date, to: Date) {
  return recordPremiumPeriod(database().db, {
    studentId,
    tierRank,
    startsAt: from,
    endsAt: to,
    createdBy: ADMIN,
  });
}

const mailsTo = (studentId: string) => mails.filter((mail) => mail.studentId === studentId);
const news = (studentId: string) => listNotifications(database().db, studentId);

describe("when the job runs", () => {
  it("runs every hour, Nepal time, so the ended email comes on the day it ends", () => {
    expect(PREMIUM_ENDINGS_CRON).toBe("20 * * * *");
    expect(PREMIUM_ENDINGS_TIME_ZONE).toBe("Asia/Kathmandu");
  });
});

describe("three days before the end (story 163)", () => {
  it("emails and notifies the Student once, even when the job runs again", async () => {
    const student = randomUUID();
    await period(student, 2, days(-27), hourBefore(days(3)));
    const memory = await run(NOW);
    await run(days(1));
    expect(mailsTo(student)).toEqual([
      {
        to: `${student}@example.com`,
        studentId: student,
        message: {
          template: "premium-ending",
          data: { tier: "Max", endsOn: "13 Dec 2026", freeTier: "Basic" },
        },
      },
    ]);
    expect(await news(student)).toEqual([
      expect.objectContaining({
        kind: "premium-ending",
        title: "Your Max Premium Period ends on 13 Dec 2026",
        text: "Renew on the Tiers page to carry on without a gap. After it ends you are on Basic, and every Result you earned stays.",
        link: "/tiers",
        readAt: null,
      }),
    ]);
    expect(memory.lines()).toContainEqual(
      expect.objectContaining({
        message: "premium endings told",
        ending: 1,
        ended: 0,
        correlation_id: CORRELATION_ID,
      }),
    );
  });

  it("waits while more than three days are left", async () => {
    const student = randomUUID();
    await period(student, 1, days(-20), hourAfter(days(3)));
    await run(NOW);
    expect(mailsTo(student)).toEqual([]);
    expect(await news(student)).toEqual([]);
  });

  it("says nothing for a period a renewal carries on (story 160)", async () => {
    const student = randomUUID();
    await period(student, 1, days(-28), days(2));
    await period(student, 1, days(2), days(32));
    await run(NOW);
    await run(hourAfter(days(2)));
    expect(mailsTo(student)).toEqual([]);
    expect(await news(student)).toEqual([]);
  });

  it("tells about the Max period after an upgrade, never the Plus one it ended", async () => {
    const student = randomUUID();
    await recordPremiumPeriod(database().db, {
      studentId: student,
      tierRank: 1,
      startsAt: days(-28),
      endsAt: days(2),
      createdBy: ADMIN,
      endedEarlyAt: days(-1),
      endedEarlyReason: "A Premium Request was approved",
    });
    await period(student, 2, days(-1), days(2));
    await run(NOW);
    expect(mailsTo(student).map((mail) => mail.message)).toEqual([
      {
        template: "premium-ending",
        data: { tier: "Max", endsOn: "12 Dec 2026", freeTier: "Basic" },
      },
    ]);
  });

  it("tells again for a new end an Admin moved it to", async () => {
    const student = randomUUID();
    await period(student, 1, days(-28), days(2));
    await run(NOW);
    const moved = await changePremiumEnd(
      { db: database().db, tierNames: () => Promise.resolve(["Basic", "Plus", "Max"] as const) },
      {
        adminId: ADMIN,
        studentId: student,
        endsOn: "2026-12-30",
        reason: "Paid in person",
        at: NOW,
      },
    );
    expect(moved.ok).toBe(true);
    await run(days(1));
    await run(days(17));
    expect(mailsTo(student).map((mail) => mail.message.data)).toEqual([
      { tier: "Plus", endsOn: "12 Dec 2026", freeTier: "Basic" },
      { tier: "Plus", endsOn: "30 Dec 2026", freeTier: "Basic" },
    ]);
  });

  it("is never sent late for a period that has already ended", async () => {
    const student = randomUUID();
    await period(student, 1, days(-30), days(-1));
    await run(NOW);
    expect(mailsTo(student).map((mail) => mail.message.template)).toEqual(["premium-ended"]);
  });
});

describe("once the Premium Period has ended (stories 58 and 163)", () => {
  it("emails the Student once, and they are on Basic with no job needed", async () => {
    const student = randomUUID();
    await period(student, 1, days(-30), NOW);
    expect(await tierAt(database().db, student, NOW)).toEqual({
      rank: 0,
      trial: false,
      endsAt: null,
    });
    const memory = await run(hourAfter(NOW));
    await run(days(1));
    expect(mailsTo(student)).toEqual([
      {
        to: `${student}@example.com`,
        studentId: student,
        message: { template: "premium-ended", data: { tier: "Plus", freeTier: "Basic" } },
      },
    ]);
    expect(memory.lines()).toContainEqual(
      expect.objectContaining({ message: "premium endings told", ending: 0, ended: 1 }),
    );
  });

  it("says nothing before the end, nor when a renewal carries on", async () => {
    const running = randomUUID();
    const renewed = randomUUID();
    await period(running, 2, days(-1), days(30));
    await period(renewed, 1, days(-30), days(-1));
    await period(renewed, 2, days(-1), days(29));
    await run(NOW);
    expect(mailsTo(running)).toEqual([]);
    expect(mailsTo(renewed)).toEqual([]);
  });

  it("sends no ended email when an Admin ended it early (the Student was told then)", async () => {
    const student = randomUUID();
    await period(student, 1, days(-10), days(20));
    const ended = await endPremiumEarly(
      { db: database().db, tierNames: () => Promise.resolve(["Basic", "Plus", "Max"] as const) },
      { adminId: ADMIN, studentId: student, reason: "Payment returned", at: days(-1) },
    );
    expect(ended.ok).toBe(true);
    await run(NOW);
    await run(days(21));
    expect(mailsTo(student)).toEqual([]);
  });

  it("uses the Tiers' names from Settings", async () => {
    const student = randomUUID();
    await period(student, 2, days(-30), days(-1));
    await premiumEndingsJob({
      db: database().db,
      now: () => NOW,
      tierNames: () => Promise.resolve(["Free", "Silver", "Gold"] as const),
      studentEmail: () => Promise.resolve("someone@example.com"),
      sendMail: (mail) => {
        mails.push(mail);
        return Promise.resolve();
      },
    }).handle(envelope, memoryLogger().logger);
    expect(mailsTo(student)[0]?.message.data).toEqual({ tier: "Gold", freeTier: "Free" });
  });

  it("still marks it told when the Student has no address", async () => {
    const student = randomUUID();
    await period(student, 1, days(-30), days(-1));
    await premiumEndingsJob({
      db: database().db,
      now: () => NOW,
      tierNames: () => Promise.resolve(["Basic", "Plus", "Max"] as const),
      studentEmail: () => Promise.resolve(null),
      sendMail: (mail) => {
        mails.push(mail);
        return Promise.resolve();
      },
    }).handle(envelope, memoryLogger().logger);
    await run(days(1));
    expect(mailsTo(student)).toEqual([]);
  });
});
