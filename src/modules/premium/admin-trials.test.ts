import { randomUUID } from "node:crypto";

import { adminActionsAbout } from "@/lib/admin-actions";
import { listNotifications } from "@/modules/notifications";
import { freshTestDatabase } from "@tests/support/database";

import {
  coversOf,
  endTrialEarly,
  recordPremiumPeriod,
  recordTrial,
  startTrialByHand,
  studentTrial,
  tierAt,
  type PremiumAdminDeps,
} from "./index";

// Ticket 40 (stories 182, 183 and 187): an Admin ends a Student's Trial early, or starts one by
// hand for a Student who never had one, each with a reason, kept in the Admin action record on
// the Student and told to the Student; and the Students list reads every Student's Tier at once.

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

async function onTrial(studentId: string): Promise<void> {
  await recordTrial(database().db, {
    studentId,
    tierRank: 1,
    startsAt: days(-1),
    endsAt: days(2),
    consultancyLinkId: randomUUID(),
  });
}

async function paying(studentId: string, tierRank: 1 | 2 = 1): Promise<void> {
  await recordPremiumPeriod(database().db, {
    studentId,
    tierRank,
    startsAt: days(-10),
    endsAt: days(20),
    createdBy: ADMIN,
  });
}

describe("ending a Trial early (story 187)", () => {
  it("ends it now, puts the Student on Basic, records the reason and tells the Student", async () => {
    const studentId = randomUUID();
    await onTrial(studentId);
    const change = { studentId, adminId: ADMIN, at: NOW, reason: "Linked by mistake" };
    expect(await endTrialEarly(deps(), change)).toEqual({ ok: true, freeTier: "Basic" });
    expect(await tierAt(database().db, studentId, days(0.1))).toMatchObject({ rank: 0 });
    expect(await studentTrial(database().db, studentId, days(0.1))).toMatchObject({
      state: "ended",
      endNewsDue: false,
    });
    const lines = await adminActionsAbout(database().db, "student", studentId);
    expect(lines.map((line) => [line.what, line.reason])).toEqual([
      ["Ended the Plus Trial early", "Linked by mistake"],
    ]);
    const [news] = await listNotifications(database().db, studentId);
    expect(news).toMatchObject({ kind: "trial", title: "Your Trial has ended", link: "/tiers" });
  });

  it("is refused when no Trial is running, and for a value it cannot take", async () => {
    const studentId = randomUUID();
    const change = { studentId, adminId: ADMIN, at: NOW, reason: "Linked by mistake" };
    expect(await endTrialEarly(deps(), change)).toEqual({ ok: false, reason: "none" });
    expect(await endTrialEarly(deps(), { ...change, studentId: "x" })).toEqual({
      ok: false,
      reason: "invalid",
    });
    expect(await endTrialEarly(deps(), { ...change, reason: " " })).toEqual({
      ok: false,
      reason: "invalid",
    });
  });
});

describe("starting a Trial by hand (story 187)", () => {
  const terms = { tierRank: 2, days: 3 } as const;

  it("starts it now for the Trial's days, records it on the Student with the reason and tells them", async () => {
    const studentId = randomUUID();
    const change = { studentId, adminId: ADMIN, at: NOW, reason: "Approved before Trials" };
    expect(await startTrialByHand(deps(), { ...change, ...terms })).toEqual({
      ok: true,
      tierName: "Max",
      endsAt: days(3),
    });
    expect(await tierAt(database().db, studentId, days(1))).toMatchObject({
      rank: 2,
      trial: true,
    });
    const lines = await adminActionsAbout(database().db, "student", studentId);
    expect(lines.map((line) => [line.what, line.reason])).toEqual([
      ["Started a 3-day Max Trial by hand", "Approved before Trials"],
    ]);
    const [news] = await listNotifications(database().db, studentId);
    expect(news).toMatchObject({ kind: "trial", title: "Your 3-day Max Trial has started" });
  });

  it("is refused for a Student who is paying or has had a Trial, even ended early", async () => {
    const payer = randomUUID();
    await paying(payer);
    const change = { adminId: ADMIN, at: NOW, reason: "Approved before Trials", ...terms };
    expect(await startTrialByHand(deps(), { ...change, studentId: payer })).toEqual({
      ok: false,
      reason: "paying",
    });
    const had = randomUUID();
    await onTrial(had);
    await endTrialEarly(deps(), { studentId: had, adminId: ADMIN, at: NOW, reason: "Ended it" });
    expect(await startTrialByHand(deps(), { ...change, studentId: had })).toEqual({
      ok: false,
      reason: "had",
    });
  });

  it("gives one Trial when two Admins start it at the same moment", async () => {
    const studentId = randomUUID();
    const change = { studentId, adminId: ADMIN, at: NOW, reason: "Approved before Trials" };
    const answers = await Promise.all([
      startTrialByHand(deps(), { ...change, ...terms }),
      startTrialByHand(deps(), { ...change, ...terms }),
    ]);
    expect(answers.filter((answer) => answer.ok)).toHaveLength(1);
    expect(answers.find((answer) => !answer.ok)).toEqual({ ok: false, reason: "had" });
  });

  it("refuses values it cannot take", async () => {
    const change = { studentId: randomUUID(), adminId: ADMIN, at: NOW, reason: "Some reason" };
    for (const wrong of [{ days: 0 }, { tierRank: 0 }, { reason: "" }, { adminId: "x" }])
      expect(await startTrialByHand(deps(), { ...change, ...terms, ...wrong })).toEqual({
        ok: false,
        reason: "invalid",
      });
  });
});

describe("every Student's cover at once, for the Students list (stories 182 and 183)", () => {
  it("answers the Premium Period first, then a Trial, with its end; Basic Students are absent", async () => {
    const id = {
      plus: randomUUID(),
      max: randomUUID(),
      trier: randomUUID(),
      both: randomUUID(),
      free: randomUUID(),
    };
    await paying(id.plus, 1);
    await paying(id.max, 2);
    await onTrial(id.trier);
    await onTrial(id.both);
    await paying(id.both, 1);
    const covers = await coversOf(database().db, [...Object.values(id), "x"], NOW);
    expect(covers.get(id.plus)).toEqual({ rank: 1, trial: false, endsAt: days(20) });
    expect(covers.get(id.max)).toEqual({ rank: 2, trial: false, endsAt: days(20) });
    expect(covers.get(id.trier)).toEqual({ rank: 1, trial: true, endsAt: days(2) });
    expect(covers.get(id.both)).toMatchObject({ trial: false });
    expect(covers.has(id.free)).toBe(false);
    expect((await coversOf(database().db, null, NOW)).get(id.trier)).toMatchObject({ trial: true });
    expect(await coversOf(database().db, [], NOW)).toEqual(new Map());
  });
});
