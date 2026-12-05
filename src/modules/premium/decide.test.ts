import { createRateLimiter, memoryRateLimitStore } from "@/lib/rate-limit";
import { randomUUID } from "node:crypto";

import { adminActionsAbout } from "@/lib/admin-actions";
import { listNotifications } from "@/modules/notifications";
import { changeSetting, STARTING_SETTINGS } from "@/modules/settings";
import { fakeStorage } from "@tests/support/fake-storage";
import { freshTestDatabase } from "@tests/support/database";
import { HOSTILE_STRINGS } from "@tests/support/hostile-input";

import {
  approvalPreview,
  approveRequest,
  decidedRequests,
  keepProof,
  recordPremiumPeriod,
  recordTrial,
  rejectRequest,
  sendPremiumRequest,
  standingsOf,
  studentRequests,
  studentTrial,
  tierAt,
  waitingRequest,
  waitingRequestCount,
  waitingRequests,
  type DecideDeps,
  type PremiumDecidedMail,
  type RequestTerms,
} from "./index";

// Ticket 38 (stories 158 to 162 and 203 to 207; ADR 0007): an Admin approves a waiting Premium
// Request, which starts the Premium Period (a new one now, a renewal after the current end, an
// upgrade from now to the same end date) and ends a running Trial; or rejects it with a reason.
// Each decision is recorded with who and when, told to the Student and emailed to them.

const database = freshTestDatabase();
const NOW = new Date("2026-12-05T06:00:00Z");
const DAY = 24 * 60 * 60 * 1000;
const days = (n: number): Date => new Date(NOW.getTime() + n * DAY);
const later = (ms: number): Date => new Date(NOW.getTime() + ms);
const PDF = new TextEncoder().encode(
  "%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<<>>\n%%EOF\n",
);
const ADMIN = randomUUID();
const SETTINGS_ADMIN = { id: ADMIN, name: "Bikash Admin" };

/** The Student's notification with this title (the "sent" one is written at the real time). */
async function news(studentId: string, title: string) {
  return (await listNotifications(database().db, studentId)).find((item) => item.title === title);
}

async function* once(bytes: Uint8Array): AsyncGenerator<Uint8Array> {
  await Promise.resolve();
  yield bytes;
}

let mails: PremiumDecidedMail[];

beforeEach(() => {
  mails = [];
});

function deps(): DecideDeps {
  return {
    db: database().db,
    tierNames: () => Promise.resolve(["Basic", "Plus", "Max"] as const),
    studentEmail: () => Promise.resolve("sita@example.com"),
    sendMail: (mail) => {
      mails.push(mail);
      return Promise.resolve();
    },
  };
}

/** A waiting request of this kind and Tier, sent a moment before NOW. */
async function asked(
  studentId: string,
  terms: Omit<RequestTerms, "tierName">,
  sentAt = later(-60_000),
): Promise<string> {
  const store = fakeStorage();
  const kept = await keepProof(database().db, store.storage, {
    studentId,
    stream: once(PDF),
    at: NOW,
  });
  if (!kept.ok) throw new Error("no proof");
  const sent = await sendPremiumRequest(
    {
      db: database().db,
      limiter: createRateLimiter(memoryRateLimitStore()),
      terms: () => Promise.resolve({ ...terms, tierName: "Plus" }),
      adminEmails: () => Promise.resolve([]),
      sendMail: () => Promise.resolve(),
    },
    {
      studentId,
      entry: { choice: "1", proofId: kept.fileId, note: "" },
      address: "203.0.113.9",
      at: sentAt,
      correlationId: "c",
    },
  );
  if (!sent.ok) throw new Error(`not sent: ${sent.reason}`);
  return sent.requestId;
}

const approve = (requestId: string, extra: { tierRank?: 1 | 2; months?: number; at?: Date } = {}) =>
  approveRequest(deps(), {
    requestId,
    adminId: ADMIN,
    at: NOW,
    correlationId: "corr-38",
    ...extra,
  });

describe("the waiting requests (story 203)", () => {
  it("lists them oldest first, with their kind, and counts them for the menu", async () => {
    const before = await waitingRequestCount(database().db);
    const first = await asked(
      randomUUID(),
      { kind: "new", tierRank: 2, amount: 2500 },
      later(-90_000),
    );
    const second = await asked(randomUUID(), { kind: "renewal", tierRank: 1, amount: 1500 });
    const ids = (await waitingRequests(database().db)).map((request) => request.id);
    expect(ids.indexOf(first)).toBeLessThan(ids.indexOf(second));
    expect(await waitingRequestCount(database().db)).toBe(before + 2);
    expect(await waitingRequest(database().db, second)).toMatchObject({
      kind: "renewal",
      tierRank: 1,
      amount: 1500,
    });
    expect(await waitingRequest(database().db, "not-an-id")).toBeNull();
  });
});

describe("approving a new request (stories 158, 162 and 205)", () => {
  it("starts a Premium Period now for the default length and tells the Student", async () => {
    const studentId = randomUUID();
    const requestId = await asked(studentId, { kind: "new", tierRank: 2, amount: 2500 });
    const answer = await approve(requestId);
    expect(answer).toEqual({
      ok: true,
      kind: "new",
      tierName: "Max",
      startsAt: NOW,
      endsAt: new Date("2027-01-05T06:00:00Z"),
    });
    expect(await tierAt(database().db, studentId, later(1))).toEqual({
      rank: 2,
      trial: false,
      endsAt: new Date("2027-01-05T06:00:00Z"),
    });
    expect((await standingsOf(database().db, [studentId], later(1))).paying.has(studentId)).toBe(
      true,
    );
    const [request] = await studentRequests(database().db, studentId);
    expect(request).toMatchObject({ state: "approved", decidedAt: NOW });
    expect(await news(studentId, "Your Premium Request was approved")).toMatchObject({
      kind: "request",
      text: "You are on Max until 5 Jan 2027. Module Mocks are open.",
      link: "/tests",
    });
    expect(mails).toEqual([
      {
        to: "sita@example.com",
        studentId,
        message: {
          template: "premium-decided",
          data: { decision: "approved", tier: "Max", endsOn: "5 Jan 2027" },
        },
      },
    ]);
  });

  it("records who approved it and when, in the Admin action record and the decided list", async () => {
    const requestId = await asked(randomUUID(), { kind: "new", tierRank: 1, amount: 1500 });
    await approve(requestId);
    expect(await adminActionsAbout(database().db, "request", requestId)).toEqual([
      expect.objectContaining({
        adminId: ADMIN,
        what: "Approved a Premium Request: Plus until 5 Jan 2027",
        at: NOW,
      }),
    ]);
    const decided = (await decidedRequests(database().db)).find((row) => row.id === requestId);
    expect(decided).toMatchObject({
      state: "approved",
      decidedBy: ADMIN,
      decidedAt: NOW,
      tierRank: 1,
      period: { startsAt: NOW, endsAt: new Date("2027-01-05T06:00:00Z") },
    });
  });

  it("takes the Tier and the length the Admin chose", async () => {
    const studentId = randomUUID();
    const requestId = await asked(studentId, { kind: "new", tierRank: 2, amount: 2500 });
    expect(await approve(requestId, { tierRank: 1, months: 3 })).toMatchObject({
      ok: true,
      tierName: "Plus",
      endsAt: new Date("2027-03-05T06:00:00Z"),
    });
    expect((await tierAt(database().db, studentId, later(1))).rank).toBe(1);
  });

  it("starts from the default length in Settings, so changing the Setting changes it", async () => {
    await changeSetting(database().db, {
      key: "premium",
      value: { ...STARTING_SETTINGS.premium, defaultPeriodMonths: 6 },
      admin: SETTINGS_ADMIN,
    });
    try {
      const requestId = await asked(randomUUID(), { kind: "new", tierRank: 1, amount: 1500 });
      const waiting = await waitingRequest(database().db, requestId);
      if (waiting === null) throw new Error("not waiting");
      expect(await approvalPreview(database().db, waiting, NOW)).toMatchObject({
        defaultMonths: 6,
        plan: { ok: true, endsAt: new Date("2027-06-05T06:00:00Z") },
      });
      expect(await approve(requestId)).toMatchObject({ endsAt: new Date("2027-06-05T06:00:00Z") });
    } finally {
      await changeSetting(database().db, {
        key: "premium",
        value: STARTING_SETTINGS.premium,
        admin: SETTINGS_ADMIN,
      });
    }
  });

  it("ends a running Trial: the Student is simply on the Tier they paid for (story 162)", async () => {
    const studentId = randomUUID();
    await recordTrial(database().db, {
      studentId,
      tierRank: 1,
      startsAt: days(-1),
      endsAt: days(2),
    });
    const requestId = await asked(studentId, { kind: "new", tierRank: 2, amount: 2500 });
    await approve(requestId);
    expect(await studentTrial(database().db, studentId, later(1))).toMatchObject({
      state: "ended",
      endsAt: NOW,
      endNewsDue: false,
    });
    expect(await tierAt(database().db, studentId, days(3))).toMatchObject({
      rank: 2,
      trial: false,
    });
  });
});

describe("approving a renewal (story 160)", () => {
  it("starts the new Premium Period when the current one ends", async () => {
    const studentId = randomUUID();
    await recordPremiumPeriod(database().db, {
      studentId,
      tierRank: 1,
      startsAt: days(-25),
      endsAt: days(5),
      createdBy: ADMIN,
    });
    const requestId = await asked(studentId, { kind: "renewal", tierRank: 1, amount: 1500 });
    const answer = await approve(requestId);
    expect(answer).toMatchObject({
      ok: true,
      startsAt: days(5),
      endsAt: new Date("2027-01-10T06:00:00Z"),
    });
    expect((await tierAt(database().db, studentId, days(20))).endsAt).toEqual(
      new Date("2027-01-10T06:00:00Z"),
    );
    expect((await news(studentId, "Your Premium Request was approved"))?.text).toBe(
      "Your next Plus Premium Period runs from 10 Dec 2026 to 10 Jan 2027.",
    );
  });
});

describe("approving an upgrade (story 161; decision 73)", () => {
  it("ends the Plus period now and gives Max from now to the same end date, whatever was chosen", async () => {
    const studentId = randomUUID();
    await recordPremiumPeriod(database().db, {
      studentId,
      tierRank: 1,
      startsAt: days(-10),
      endsAt: days(20),
      createdBy: ADMIN,
    });
    const requestId = await asked(studentId, { kind: "upgrade", tierRank: 2, amount: 1000 });
    const answer = await approve(requestId, { tierRank: 1, months: 12 });
    expect(answer).toEqual({
      ok: true,
      kind: "upgrade",
      tierName: "Max",
      startsAt: NOW,
      endsAt: days(20),
    });
    expect(await tierAt(database().db, studentId, later(1))).toEqual({
      rank: 2,
      trial: false,
      endsAt: days(20),
    });
    expect(await adminActionsAbout(database().db, "request", requestId)).toEqual([
      expect.objectContaining({ what: "Approved an upgrade: Max until 25 Dec 2026" }),
    ]);
  });

  it("is refused, and nothing changes, when the Student is no longer on Plus", async () => {
    const studentId = randomUUID();
    await recordPremiumPeriod(database().db, {
      studentId,
      tierRank: 1,
      startsAt: days(-10),
      endsAt: days(20),
      createdBy: ADMIN,
    });
    const requestId = await asked(studentId, { kind: "upgrade", tierRank: 2, amount: 1000 });
    expect(await approve(requestId, { at: days(21) })).toEqual({ ok: false, reason: "changed" });
    expect(await waitingRequest(database().db, requestId)).not.toBeNull();
    expect(mails).toEqual([]);
  });
});

describe("rejecting a request (stories 159 and 206)", () => {
  it("keeps the reason for the Student, tells them, and lets them send a new request", async () => {
    const studentId = randomUUID();
    const requestId = await asked(studentId, { kind: "new", tierRank: 2, amount: 2500 });
    const reason = "The screenshot shows a different amount.";
    expect(
      await rejectRequest(deps(), {
        requestId,
        reason: `  ${reason} `,
        adminId: ADMIN,
        at: NOW,
        correlationId: "c",
      }),
    ).toEqual({ ok: true, tierName: "Max" });
    expect((await studentRequests(database().db, studentId))[0]).toMatchObject({
      state: "rejected",
      reason,
    });
    expect((await tierAt(database().db, studentId, later(1))).rank).toBe(0);
    expect(await news(studentId, "Your Premium Request was not approved")).toMatchObject({
      link: "/tiers/request",
    });
    expect(mails[0]?.message.data).toEqual({ decision: "rejected", tier: "Max" });
    expect(JSON.stringify(mails)).not.toContain("screenshot");
    expect(await adminActionsAbout(database().db, "request", requestId)).toEqual([
      expect.objectContaining({
        what: "Rejected a Premium Request for Max",
        reason,
        adminId: ADMIN,
      }),
    ]);
    await asked(studentId, { kind: "new", tierRank: 2, amount: 2500 });
  });

  it.each(["", "   ", "x".repeat(501)])(
    "refuses a missing or over-long reason %#",
    async (reason) => {
      const requestId = await asked(randomUUID(), { kind: "new", tierRank: 2, amount: 2500 });
      const answer = await rejectRequest(deps(), {
        requestId,
        reason,
        adminId: ADMIN,
        at: NOW,
        correlationId: "c",
      });
      expect(answer).toEqual({ ok: false, reason: "invalid" });
      expect(await waitingRequest(database().db, requestId)).not.toBeNull();
    },
  );

  it("stores an injection-shaped reason as plain text, never run", async () => {
    for (const reason of HOSTILE_STRINGS.filter(
      (text) => text.trim() !== "" && text.length <= 500,
    )) {
      const studentId = randomUUID();
      const requestId = await asked(studentId, { kind: "new", tierRank: 2, amount: 2500 });
      await rejectRequest(deps(), {
        requestId,
        reason,
        adminId: ADMIN,
        at: NOW,
        correlationId: "c",
      });
      expect((await studentRequests(database().db, studentId))[0]?.reason).toBe(reason.trim());
    }
  });
});

describe("a request is decided once", () => {
  it("answers decided for a second decision, and not found for an unknown request", async () => {
    const requestId = await asked(randomUUID(), { kind: "new", tierRank: 2, amount: 2500 });
    await approve(requestId);
    expect(await approve(requestId)).toEqual({ ok: false, reason: "decided" });
    expect(
      await rejectRequest(deps(), {
        requestId,
        reason: "Too late now",
        adminId: ADMIN,
        at: NOW,
        correlationId: "c",
      }),
    ).toEqual({ ok: false, reason: "decided" });
    expect(await approve(randomUUID())).toEqual({ ok: false, reason: "not-found" });
    expect(await approve("1; DROP TABLE premium_requests")).toEqual({
      ok: false,
      reason: "not-found",
    });
  });

  it("lets only one of two Admins approving at the same moment win", async () => {
    const studentId = randomUUID();
    const requestId = await asked(studentId, { kind: "new", tierRank: 2, amount: 2500 });
    const answers = await Promise.all([approve(requestId), approve(requestId)]);
    expect(answers.filter((answer) => answer.ok)).toHaveLength(1);
    expect(answers.filter((answer) => !answer.ok)).toEqual([{ ok: false, reason: "decided" }]);
    expect(mails).toHaveLength(1);
  });

  it("refuses a length Settings does not offer, or a Tier that is not paid", async () => {
    const requestId = await asked(randomUUID(), { kind: "new", tierRank: 2, amount: 2500 });
    expect(await approve(requestId, { months: 5 })).toEqual({ ok: false, reason: "invalid" });
    expect(
      await approveRequest(deps(), {
        requestId,
        adminId: ADMIN,
        at: NOW,
        correlationId: "c",
        tierRank: 0,
      }),
    ).toEqual({
      ok: false,
      reason: "invalid",
    });
  });
});
