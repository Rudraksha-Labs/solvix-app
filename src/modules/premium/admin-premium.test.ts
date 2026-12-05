import { randomUUID } from "node:crypto";

import { adminActionsAbout } from "@/lib/admin-actions";
import { listNotifications } from "@/modules/notifications";
import { freshTestDatabase } from "@tests/support/database";
import { HOSTILE_STRINGS } from "@tests/support/hostile-input";

import {
  changePremiumEnd,
  endPremiumEarly,
  recordPremiumPeriod,
  recordTrial,
  studentPeriods,
  studentTrial,
  tierAt,
  turnPremiumOn,
  type PremiumAdminDeps,
} from "./index";

// Ticket 38 (stories 185 and 186): an Admin turns Premium on for a Student directly (a payment
// made in person), with a note; ends it today; or moves its end date; each with a reason, kept in
// the Admin action record on the Student and told to the Student.

const database = freshTestDatabase();
const NOW = new Date("2026-12-05T06:00:00Z");
const DAY = 24 * 60 * 60 * 1000;
const days = (n: number): Date => new Date(NOW.getTime() + n * DAY);
const ADMIN = randomUUID();

function deps(): PremiumAdminDeps {
  return {
    db: database().db,
    tierNames: () => Promise.resolve(["Basic", "Plus", "Max"] as const),
  };
}

async function paying(studentId: string, endsIn = 20): Promise<void> {
  await recordPremiumPeriod(database().db, {
    studentId,
    tierRank: 1,
    startsAt: days(-10),
    endsAt: days(endsIn),
    createdBy: ADMIN,
  });
}

describe("turning Premium on directly (story 185)", () => {
  it("starts a Premium Period now with the note kept, records it on the Student and tells them", async () => {
    const studentId = randomUUID();
    const note = "Paid in cash at the office.";
    const answer = await turnPremiumOn(deps(), {
      studentId,
      adminId: ADMIN,
      at: NOW,
      tierRank: 2,
      months: 3,
      note,
    });
    expect(answer).toEqual({ ok: true, tierName: "Max", endsAt: new Date("2027-03-05T06:00:00Z") });
    expect(await tierAt(database().db, studentId, days(1))).toMatchObject({
      rank: 2,
      trial: false,
    });
    expect(await studentPeriods(database().db, studentId)).toEqual([
      expect.objectContaining({
        tierRank: 2,
        startsAt: NOW,
        createdBy: ADMIN,
        note,
        requestId: null,
      }),
    ]);
    expect(await adminActionsAbout(database().db, "student", studentId)).toEqual([
      expect.objectContaining({ what: "Turned Premium on: Max for 3 months", reason: note }),
    ]);
    expect((await listNotifications(database().db, studentId))[0]).toMatchObject({
      title: "You are on Max",
      text: "An Admin turned Max on for you, until 5 Mar 2027.",
    });
  });

  it("ends a running Trial", async () => {
    const studentId = randomUUID();
    await recordTrial(database().db, {
      studentId,
      tierRank: 1,
      startsAt: days(-1),
      endsAt: days(2),
    });
    await turnPremiumOn(deps(), {
      studentId,
      adminId: ADMIN,
      at: NOW,
      tierRank: 1,
      months: 1,
      note: "Paid at the office",
    });
    expect(await studentTrial(database().db, studentId, days(1))).toMatchObject({ state: "ended" });
  });

  it("is refused for a Student who is paying already", async () => {
    const studentId = randomUUID();
    await paying(studentId);
    expect(
      await turnPremiumOn(deps(), {
        studentId,
        adminId: ADMIN,
        at: NOW,
        tierRank: 2,
        months: 1,
        note: "Paid twice",
      }),
    ).toEqual({ ok: false, reason: "paying" });
    expect(await studentPeriods(database().db, studentId)).toHaveLength(1);
  });

  it.each([
    { note: "" },
    { note: "x".repeat(501) },
    { months: 5 },
    { tierRank: 0 },
    { studentId: "../admin" },
  ])("refuses input that is not well formed: %o", async (wrong) => {
    const input = {
      studentId: randomUUID(),
      adminId: ADMIN,
      at: NOW,
      tierRank: 1,
      months: 1,
      note: "Paid",
      ...wrong,
    };
    expect(await turnPremiumOn(deps(), input)).toEqual({ ok: false, reason: "invalid" });
  });

  it("keeps an injection-shaped note as plain text", async () => {
    const note =
      HOSTILE_STRINGS.find((text) => text.includes("<script")) ?? "<script>alert(1)</script>";
    const studentId = randomUUID();
    await turnPremiumOn(deps(), {
      studentId,
      adminId: ADMIN,
      at: NOW,
      tierRank: 1,
      months: 1,
      note,
    });
    expect((await studentPeriods(database().db, studentId))[0]?.note).toBe(note.trim());
  });
});

describe("ending Premium early (story 186)", () => {
  it("ends it now, and a renewal that had not begun, with the reason recorded", async () => {
    const studentId = randomUUID();
    await paying(studentId);
    await recordPremiumPeriod(database().db, {
      studentId,
      tierRank: 1,
      startsAt: days(20),
      endsAt: days(50),
      createdBy: ADMIN,
    });
    const reason = "The payment was refunded.";
    expect(await endPremiumEarly(deps(), { studentId, adminId: ADMIN, at: NOW, reason })).toEqual({
      ok: true,
      freeTier: "Basic",
    });
    expect((await tierAt(database().db, studentId, new Date(NOW.getTime() + 1))).rank).toBe(0);
    expect((await tierAt(database().db, studentId, days(30))).rank).toBe(0);
    expect(await adminActionsAbout(database().db, "student", studentId)).toEqual([
      expect.objectContaining({ what: "Ended the Premium Period early (Plus)", reason }),
    ]);
    const periods = await studentPeriods(database().db, studentId);
    expect(periods.map((period) => period.endedEarlyReason)).toEqual([reason, reason]);
  });

  it("is refused when the Student is not paying, or without a reason", async () => {
    expect(
      await endPremiumEarly(deps(), {
        studentId: randomUUID(),
        adminId: ADMIN,
        at: NOW,
        reason: "No reason",
      }),
    ).toEqual({ ok: false, reason: "none" });
    const studentId = randomUUID();
    await paying(studentId);
    expect(
      await endPremiumEarly(deps(), { studentId, adminId: ADMIN, at: NOW, reason: " " }),
    ).toEqual({
      ok: false,
      reason: "invalid",
    });
  });
});

describe("changing the end date (story 186)", () => {
  it("moves the end to the chosen day, keeping the time of day", async () => {
    const studentId = randomUUID();
    await paying(studentId);
    const answer = await changePremiumEnd(deps(), {
      studentId,
      adminId: ADMIN,
      at: NOW,
      endsOn: "2027-02-10",
      reason: "Office closed for a week",
    });
    expect(answer).toEqual({ ok: true, endsAt: new Date("2027-02-10T06:00:00Z") });
    expect((await tierAt(database().db, studentId, days(40))).rank).toBe(1);
    expect(await adminActionsAbout(database().db, "student", studentId)).toEqual([
      expect.objectContaining({
        what: "Changed the end of the Premium Period from 25 Dec 2026 to 10 Feb 2027",
        reason: "Office closed for a week",
      }),
    ]);
  });

  it("moves the last period when a renewal follows", async () => {
    const studentId = randomUUID();
    await paying(studentId);
    await recordPremiumPeriod(database().db, {
      studentId,
      tierRank: 1,
      startsAt: days(20),
      endsAt: days(50),
      createdBy: ADMIN,
    });
    await changePremiumEnd(deps(), {
      studentId,
      adminId: ADMIN,
      at: NOW,
      endsOn: "2027-03-01",
      reason: "A gift",
    });
    expect((await tierAt(database().db, studentId, days(70))).rank).toBe(1);
    expect((await tierAt(database().db, studentId, days(10))).endsAt).toEqual(days(20));
  });

  it("is refused for a day in the past, or for a Student not paying", async () => {
    const studentId = randomUUID();
    await paying(studentId);
    const move = { studentId, adminId: ADMIN, at: NOW, reason: "Mistake" };
    expect(await changePremiumEnd(deps(), { ...move, endsOn: "2026-12-01" })).toEqual({
      ok: false,
      reason: "past",
    });
    expect(await changePremiumEnd(deps(), { ...move, endsOn: "2026-13-01" })).toEqual({
      ok: false,
      reason: "invalid",
    });
    expect(
      await changePremiumEnd(deps(), { ...move, studentId: randomUUID(), endsOn: "2027-01-01" }),
    ).toEqual({ ok: false, reason: "none" });
  });
});
