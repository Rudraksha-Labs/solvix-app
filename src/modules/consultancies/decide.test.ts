import { randomUUID } from "node:crypto";

import { adminActionsAbout } from "@/lib/admin-actions";
import { createRateLimiter, memoryRateLimitStore } from "@/lib/rate-limit";
import { listNotifications } from "@/modules/notifications";
import { recordPremiumPeriod, recordTrial, tierAt } from "@/modules/premium";
import { changeSetting, readSetting } from "@/modules/settings";
import { freshTestDatabase } from "@tests/support/database";
import { HOSTILE_STRINGS } from "@tests/support/hostile-input";

import {
  addConsultancy,
  approveLink,
  askForLink,
  decidedLinks,
  linkFigures,
  listConsultancies,
  rejectLink,
  studentLink,
  waitingLinkCount,
  waitingLinks,
} from "./index";

/**
 * Ticket 15: an Admin approves or rejects a Consultancy Link (stories 19, 20, 25, 26, 30, 31 and
 * 199 to 202), through the module's public interface against a real PostgreSQL database.
 */

const database = freshTestDatabase();
const ADMIN = randomUUID();
const DAY = 24 * 60 * 60 * 1000;
/** 10 December 2026, 11:45 in Kathmandu. */
const NOW = new Date("2026-12-10T06:00:00Z");
const days = (n: number): Date => new Date(NOW.getTime() + n * DAY);
const HOUR = 60 * 60 * 1000;

// A Student asks an hour before the Admin decides at NOW: the "sent for approval" notice is
// stamped with the clock, so it must come before the decision's, whatever today's date is.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(NOW.getTime() - HOUR));
});

afterEach(() => {
  vi.useRealTimers();
});

let counter = 0;

async function consultancy(name = "Himal Education"): Promise<{ id: string; code: string }> {
  counter += 1;
  const code = `LINK${String(counter).padStart(4, "0")}`;
  const result = await addConsultancy(database().db, ADMIN, {
    name,
    contactPerson: "Ram Thapa",
    phone: "",
    email: "",
    note: "",
    partnerCode: code,
  });
  if (!result.ok) throw new Error(result.reason);
  return { id: result.consultancy.id, code };
}

/** A Student who entered this code; their waiting link's id. */
async function asked(code: string, studentId: string = randomUUID()): Promise<string> {
  const deps = { db: database().db, limiter: createRateLimiter(memoryRateLimitStore()) };
  const result = await askForLink(deps, studentId, { code }, { address: "203.0.113.9" });
  expect(result.ok).toBe(true);
  const waiting = await waitingLinks(database().db);
  const link = waiting.find((item) => item.studentId === studentId);
  if (link === undefined) throw new Error("no waiting link");
  return link.linkId;
}

function approve(linkId: string, at = NOW) {
  return approveLink(database().db, { linkId, adminId: ADMIN, at });
}

function reject(linkId: string, reason: unknown, at = NOW) {
  return rejectLink(database().db, { linkId, adminId: ADMIN, reason, at });
}

describe("a Student entering a code is told it was sent (story 25)", () => {
  it("writes the notification with the Consultancy, pointing to Settings", async () => {
    const { code } = await consultancy("Lakeview Study");
    const studentId = randomUUID();
    await asked(code, studentId);
    const [news] = await listNotifications(database().db, studentId);
    expect(news).toMatchObject({
      kind: "link",
      title: "Your Partner Code was sent for approval",
      text: "An Admin will check your link to Lakeview Study. You can use Solvix on Basic meanwhile.",
      link: "/settings/consultancy",
    });
  });
});

describe("the waiting links (story 199)", () => {
  it("lists them oldest first with the Consultancy, the code entered and when, and counts them", async () => {
    const before = await waitingLinkCount(database().db);
    const { code } = await consultancy("Everest Abroad");
    const ids = [await asked(code.toLowerCase()), await asked(code)];
    const mine = (await waitingLinks(database().db)).filter((item) => ids.includes(item.linkId));
    expect(mine.map((item) => item.linkId)).toEqual(ids);
    expect(mine[0]).toMatchObject({
      consultancy: "Everest Abroad",
      partnerCode: code,
      codeActive: true,
    });
    expect(mine[0]?.askedAt).toBeInstanceOf(Date);
    expect(await waitingLinkCount(database().db)).toBe(before + 2);
  });
});

describe("approving a link (stories 20, 26, 31 and 200)", () => {
  it("links the Student and starts a Trial now, of the Trial's Tier and days", async () => {
    const { db } = database();
    const { code } = await consultancy("Annapurna Consult");
    const studentId = randomUUID();
    const linkId = await asked(code, studentId);
    expect(await approve(linkId)).toEqual({
      ok: true,
      consultancy: "Annapurna Consult",
      trial: { tierName: "Plus", days: 3, endsAt: days(3) },
      noTrial: null,
    });
    expect(await studentLink(db, studentId)).toMatchObject({
      state: "approved",
      decidedAt: NOW,
    });
    expect(await tierAt(db, studentId, days(1))).toEqual({
      rank: 1,
      trial: true,
      endsAt: days(3),
    });
  });

  it("tells the Student, and writes the decision in the Admin action record", async () => {
    const { code } = await consultancy("Pokhara Pathways");
    const studentId = randomUUID();
    const linkId = await asked(code, studentId);
    await approve(linkId);
    const [news] = await listNotifications(database().db, studentId);
    expect(news).toMatchObject({
      kind: "link",
      title: "Your Consultancy link was approved",
      text: "You are linked to Pokhara Pathways. Your 3-day Plus Trial has started. It ends on 13 Dec 2026.",
      link: "/settings/consultancy",
    });
    expect(await adminActionsAbout(database().db, "link", linkId)).toEqual([
      expect.objectContaining({
        adminId: ADMIN,
        what: "Approved the Consultancy Link to Pokhara Pathways: a 3-day Plus Trial started",
        reason: null,
        at: NOW,
      }),
    ]);
  });

  it("follows the Trial's Tier and days in Settings (ADR 0003)", async () => {
    const { db } = database();
    const admin = { id: ADMIN, name: "Bikash Admin" };
    const was = await readSetting(db, "trial");
    await changeSetting(db, { key: "trial", value: { tierRank: 2, days: 7 }, admin });
    const student = { id: randomUUID(), code: (await consultancy()).code };
    const result = await approve(await asked(student.code, student.id));
    await changeSetting(db, { key: "trial", value: was, admin });
    expect(result).toMatchObject({ trial: { tierName: "Max", days: 7, endsAt: days(7) } });
    expect((await tierAt(db, student.id, days(6))).rank).toBe(2);
  });

  it("links a paying Student without a Trial", async () => {
    const { db } = database();
    const { code } = await consultancy("Kathmandu Gate");
    const studentId = randomUUID();
    await recordPremiumPeriod(db, {
      studentId,
      tierRank: 1,
      startsAt: days(-2),
      endsAt: days(28),
      createdBy: ADMIN,
    });
    const linkId = await asked(code, studentId);
    expect(await approve(linkId)).toMatchObject({ ok: true, trial: null, noTrial: "paying" });
    expect((await adminActionsAbout(db, "link", linkId))[0]?.what).toBe(
      "Approved the Consultancy Link to Kathmandu Gate, without a Trial: the Student is paying",
    );
    const [news] = await listNotifications(db, studentId);
    expect(news?.text).toBe("You are linked to Kathmandu Gate.");
  });

  it("links a Student who has had a Trial without another", async () => {
    const { db } = database();
    const { code } = await consultancy();
    const studentId = randomUUID();
    await recordTrial(db, { studentId, tierRank: 1, startsAt: days(-30), endsAt: days(-27) });
    expect(await approve(await asked(code, studentId))).toMatchObject({
      ok: true,
      trial: null,
      noTrial: "had",
    });
    expect((await tierAt(db, studentId, NOW)).rank).toBe(0);
  });

  it("is permanent: a decided link cannot be decided again", async () => {
    const { code } = await consultancy();
    const linkId = await asked(code);
    await approve(linkId);
    expect(await approve(linkId, days(1))).toEqual({ ok: false, reason: "decided" });
    expect(await reject(linkId, "Changed my mind")).toEqual({ ok: false, reason: "decided" });
  });

  it("answers not found for an unknown or malformed link", async () => {
    expect(await approve(randomUUID())).toEqual({ ok: false, reason: "not-found" });
    expect(await approve("not-an-id")).toEqual({ ok: false, reason: "not-found" });
  });

  it("starts one Trial when two Admins approve at once", async () => {
    const { db } = database();
    const { code } = await consultancy();
    const studentId = randomUUID();
    const linkId = await asked(code, studentId);
    const results = await Promise.all([approve(linkId), approve(linkId)]);
    expect(results.filter((result) => result.ok)).toHaveLength(1);
    expect(await adminActionsAbout(db, "link", linkId)).toHaveLength(1);
  });
});

describe("rejecting a link (stories 30 and 201)", () => {
  it("keeps the reason for the Student, who may enter a code again", async () => {
    const { db } = database();
    const { code } = await consultancy("Lumbini Link");
    const studentId = randomUUID();
    const linkId = await asked(code, studentId);
    const reason = "  The Consultancy did not recognise you. Ask them, then try again.  ";
    expect(await reject(linkId, reason)).toEqual({ ok: true, consultancy: "Lumbini Link" });
    expect(await studentLink(db, studentId)).toMatchObject({
      state: "rejected",
      reason: reason.trim(),
      decidedAt: NOW,
    });
    expect((await tierAt(db, studentId, NOW)).rank).toBe(0);
    await asked(code, studentId);
    expect(await studentLink(db, studentId)).toMatchObject({ state: "waiting" });
  });

  it("tells the Student and records the decision with its reason", async () => {
    const { db } = database();
    const { code } = await consultancy("Mustang Mentors");
    const studentId = randomUUID();
    const linkId = await asked(code, studentId);
    await reject(linkId, "Not one of our students");
    const [news] = await listNotifications(db, studentId);
    expect(news).toMatchObject({
      kind: "link",
      title: "Your Consultancy link was not approved",
      text: "Your link to Mustang Mentors was not approved. Open Settings to see why.",
      link: "/settings/consultancy",
    });
    expect(await adminActionsAbout(db, "link", linkId)).toEqual([
      expect.objectContaining({
        what: "Rejected the Consultancy Link to Mustang Mentors",
        reason: "Not one of our students",
      }),
    ]);
  });

  it("refuses a missing, short, long or marked-up reason, deciding nothing", async () => {
    const { db } = database();
    const { code } = await consultancy();
    const studentId = randomUUID();
    const linkId = await asked(code, studentId);
    for (const reason of [undefined, "", "no", "a".repeat(501), "<script>x</script>", 42]) {
      expect(await reject(linkId, reason)).toEqual({ ok: false, reason: "invalid" });
    }
    expect(await studentLink(db, studentId)).toMatchObject({ state: "waiting" });
    expect(await adminActionsAbout(db, "link", linkId)).toEqual([]);
  });

  it("keeps an injection-shaped reason as plain text", async () => {
    const { db } = database();
    const { code } = await consultancy();
    const plain = HOSTILE_STRINGS.filter((text) => !/[<>]/.test(text) && text.trim().length >= 5);
    for (const reason of plain.filter((text) => text.length <= 500).slice(0, 4)) {
      const studentId = randomUUID();
      await reject(await asked(code, studentId), reason);
      expect((await studentLink(db, studentId))?.reason).toBe(reason.trim());
    }
  });
});

describe("decided links (story 202)", () => {
  it("lists them newest first with who decided, when, the reason and the Trial given", async () => {
    const { code } = await consultancy("Decided Ones");
    const [approved, rejected] = [await asked(code), await asked(code)];
    await approve(approved, days(1));
    await reject(rejected, "Not known to them", days(2));
    const decided = (await decidedLinks(database().db)).filter((item) =>
      [approved, rejected].includes(item.linkId),
    );
    expect(decided).toEqual([
      expect.objectContaining({
        linkId: rejected,
        state: "rejected",
        consultancy: "Decided Ones",
        decidedBy: ADMIN,
        decidedAt: days(2),
        reason: "Not known to them",
      }),
      expect.objectContaining({ linkId: approved, state: "approved", decidedAt: days(1) }),
    ]);
  });
});

describe("each Consultancy's Students (story 196)", () => {
  it("counts the waiting and gives the linked Students, by Consultancy", async () => {
    const { db } = database();
    const { id, code } = await consultancy("Counted");
    const linked = randomUUID();
    await approve(await asked(code, linked));
    await asked(code);
    await reject(await asked(code), "Not one of ours");
    expect((await linkFigures(db)).get(id)).toEqual({ waiting: 1, linkedStudentIds: [linked] });
    const listed = (await listConsultancies(db)).find((item) => item.id === id);
    expect(listed?.studentsJoined).toBe(2);
  });
});
