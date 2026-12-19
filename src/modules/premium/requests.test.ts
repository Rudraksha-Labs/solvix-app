import { createRateLimiter, memoryRateLimitStore } from "@/lib/rate-limit";
import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";

import { fakeStorage, type FakeStorage } from "@tests/support/fake-storage";
import { freshTestDatabase } from "@tests/support/database";
import { HOSTILE_STRINGS } from "@tests/support/hostile-input";
import { fileFacts } from "@/modules/files";
import { listNotifications } from "@/modules/notifications";

import {
  cancelPremiumRequest,
  keepProof,
  premiumCover,
  proofAddress,
  recordPremiumPeriod,
  recordTrial,
  sendPremiumRequest,
  studentRequests,
  type PremiumRequestMail,
  type RequestTerms,
  type SendRequestDeps,
} from "./index";
import { steadyLimiter } from "@tests/support/steady-limiter";

// Ticket 37 (stories 155 to 157 and 164; ADR 0007): a Student sends a Premium Request with a
// proof of payment, sees it waiting and may cancel it; at most one waits; the proof is theirs
// and the Admins' alone; the Admins are emailed. The kind and the amount come from the terms
// Entitlements gives (faked here at that seam), never from what the browser sent.

const database = freshTestDatabase();
const NOW = new Date("2026-12-05T06:00:00Z");
const DAY = 24 * 60 * 60 * 1000;
const days = (n: number): Date => new Date(NOW.getTime() + n * DAY);
const PDF = new TextEncoder().encode(
  "%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[]/Count 0>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n",
);

async function* once(bytes: Uint8Array): AsyncGenerator<Uint8Array> {
  await Promise.resolve();
  yield bytes;
}

let store: FakeStorage;
let mails: { request: PremiumRequestMail; correlationId: string }[];
let offered: RequestTerms | null;

beforeEach(() => {
  store = fakeStorage();
  mails = [];
  offered = { kind: "new", tierRank: 2, amount: 2500, tierName: "Max" };
});

function deps(): SendRequestDeps {
  return {
    db: database().db,
    limiter: steadyLimiter(),
    terms: () => Promise.resolve(offered),
    adminEmails: () => Promise.resolve(["a1@solvix.test", "a2@solvix.test"]),
    sendMail: (request, correlationId) => {
      mails.push({ request, correlationId });
      return Promise.resolve();
    },
  };
}

async function proofOf(studentId: string): Promise<string> {
  const kept = await keepProof(database().db, store.storage, {
    studentId,
    stream: once(PDF),
    at: NOW,
  });
  if (!kept.ok) throw new Error(`the proof was refused: ${kept.reason}`);
  return kept.fileId;
}

async function send(studentId: string, entry: Record<string, unknown> = {}) {
  const proofId = await proofOf(studentId);
  return sendPremiumRequest(deps(), {
    studentId,
    entry: { choice: "2", proofId, note: "", ...entry },
    address: "203.0.113.9",
    at: NOW,
    correlationId: "corr-1",
  });
}

describe("keeping a proof of payment (story 155)", () => {
  it("keeps a picture or PDF checked by its content", async () => {
    const studentId = randomUUID();
    const fileId = await proofOf(studentId);
    expect(await fileFacts(database().db, fileId)).toMatchObject({
      kind: "proof",
      format: "pdf",
      uploadedBy: studentId,
      attached: false,
    });
  });

  it("refuses a file that is not a picture or PDF, whatever it is called", async () => {
    const kept = await keepProof(database().db, store.storage, {
      studentId: randomUUID(),
      stream: once(new TextEncoder().encode("<script>alert(1)</script>")),
      at: NOW,
    });
    expect(kept).toEqual({ ok: false, reason: "wrong_type" });
  });

  it("refuses a file over 5 MB", async () => {
    const kept = await keepProof(database().db, store.storage, {
      studentId: randomUUID(),
      stream: once(new Uint8Array(5 * 1024 * 1024 + 1)),
      at: NOW,
    });
    expect(kept).toEqual({ ok: false, reason: "too_large" });
  });
});

describe("sending a Premium Request (stories 155 to 157)", () => {
  it("records the kind, the Tier and the amount from the terms, waiting, with the proof", async () => {
    const studentId = randomUUID();
    offered = { kind: "upgrade", tierRank: 2, amount: 1000, tierName: "Max" };
    const sent = await send(studentId, { note: "  Paid from my bank, ref 2291  " });
    expect(sent.ok).toBe(true);
    const [request] = await studentRequests(database().db, studentId);
    expect(request).toMatchObject({
      kind: "upgrade",
      tierRank: 2,
      amount: 1000,
      state: "waiting",
      sentAt: NOW,
      note: "Paid from my bank, ref 2291",
      decidedAt: null,
      reason: null,
    });
  });

  it("keeps the proof as belonging to the request, so it is never cleared away", async () => {
    const studentId = randomUUID();
    const proofId = await proofOf(studentId);
    await sendPremiumRequest(deps(), {
      studentId,
      entry: { choice: "2", proofId, note: "" },
      address: "203.0.113.9",
      at: NOW,
      correlationId: "corr-1",
    });
    expect((await fileFacts(database().db, proofId))?.attached).toBe(true);
  });

  it("asks Entitlements for the terms of the Student's own choice", async () => {
    const studentId = randomUUID();
    const asked: unknown[] = [];
    const proofId = await proofOf(studentId);
    await sendPremiumRequest(
      {
        ...deps(),
        terms: (who, choice, at) => {
          asked.push({ who, choice, at });
          return Promise.resolve(offered);
        },
      },
      {
        studentId,
        entry: { choice: "upgrade", proofId, note: "" },
        address: "203.0.113.9",
        at: NOW,
        correlationId: "c",
      },
    );
    expect(asked).toEqual([{ who: studentId, choice: "upgrade", at: NOW }]);
  });

  it("is refused when the choice is not offered to this Student now", async () => {
    const studentId = randomUUID();
    offered = null;
    expect(await send(studentId)).toEqual({ ok: false, reason: "not-offered" });
    expect(await studentRequests(database().db, studentId)).toEqual([]);
  });

  it("tells the Student it was sent, in Notifications", async () => {
    const studentId = randomUUID();
    await send(studentId);
    const [news] = await listNotifications(database().db, studentId);
    expect(news).toMatchObject({
      kind: "request",
      title: "Your Premium Request was sent",
      link: "/tiers/request",
    });
    expect(news?.text).toContain("Max");
  });

  it("emails every active Admin, with the kind, the Tier and the amount only", async () => {
    await send(randomUUID(), { note: "my bank details" });
    expect(mails).toEqual(
      ["a1@solvix.test", "a2@solvix.test"].map((to) => ({
        request: {
          to,
          message: {
            template: "premium-request",
            data: { kind: "new", tier: "Max", amount: 2500 },
          },
        },
        correlationId: "corr-1",
      })),
    );
  });

  it("lets only one request wait at a time (story 157)", async () => {
    const studentId = randomUUID();
    expect((await send(studentId)).ok).toBe(true);
    expect(await send(studentId)).toEqual({ ok: false, reason: "already-waiting" });
    expect(await studentRequests(database().db, studentId)).toHaveLength(1);
    expect(mails).toHaveLength(2);
  });

  it("keeps one waiting request in the database even when two arrive together", async () => {
    const studentId = randomUUID();
    const [first, second] = await Promise.all([send(studentId), send(studentId)]);
    expect([first.ok, second.ok].sort()).toEqual([false, true]);
    const { rows } = await database().db.execute<{ n: number }>(
      sql`SELECT count(*)::int AS n FROM premium_requests WHERE student_id = ${studentId}`,
    );
    expect(rows[0]?.n).toBe(1);
  });

  it("refuses a proof that is not the Student's own", async () => {
    const othersProof = await proofOf(randomUUID());
    const refused = await sendPremiumRequest(deps(), {
      studentId: randomUUID(),
      entry: { choice: "2", proofId: othersProof, note: "" },
      address: "203.0.113.9",
      at: NOW,
      correlationId: "c",
    });
    expect(refused).toEqual({ ok: false, reason: "no-proof" });
  });

  it("slows a Student down after five requests in an hour, so the Admins are not flooded (ticket 44)", async () => {
    const studentId = randomUUID();
    const limiter = createRateLimiter(memoryRateLimitStore(), () => NOW);
    const sendOnce = async () => {
      const entry = { choice: "2", proofId: await proofOf(studentId), note: "" };
      const sent = await sendPremiumRequest(
        { ...deps(), limiter },
        { studentId, entry, address: "203.0.113.9", at: NOW, correlationId: "c" },
      );
      const requestId = sent.ok ? sent.requestId : "";
      await cancelPremiumRequest(database().db, studentId, { requestId }, NOW);
      return sent;
    };
    for (let sent = 0; sent < 5; sent += 1) expect(await sendOnce()).toMatchObject({ ok: true });
    const mailsBefore = mails.length;
    expect(await sendOnce()).toMatchObject({ ok: false, reason: "slow-down" });
    expect(mails).toHaveLength(mailsBefore);
  });

  it("refuses a proof already used by an earlier request", async () => {
    const studentId = randomUUID();
    const entry = { choice: "2", proofId: await proofOf(studentId), note: "" };
    const first = { studentId, entry, address: "203.0.113.9", at: NOW, correlationId: "c" };
    await sendPremiumRequest(deps(), first);
    const [request] = await studentRequests(database().db, studentId);
    await cancelPremiumRequest(database().db, studentId, { requestId: request?.id }, NOW);
    expect(await sendPremiumRequest(deps(), first)).toEqual({ ok: false, reason: "no-proof" });
  });

  it("refuses an unknown proof id", async () => {
    const sent = await sendPremiumRequest(deps(), {
      studentId: randomUUID(),
      entry: { choice: "1", proofId: randomUUID(), note: "" },
      address: "203.0.113.9",
      at: NOW,
      correlationId: "c",
    });
    expect(sent).toEqual({ ok: false, reason: "no-proof" });
  });

  it.each([
    ["an amount sent by the browser", { amount: 1 }],
    ["a kind sent by the browser", { kind: "renewal" }],
    ["a Tier by name", { choice: "Max" }],
    ["the free Tier", { choice: "0" }],
    ["a missing choice", { choice: undefined }],
    ["a choice of the wrong type", { choice: 2 }],
    ["a note over 500 characters", { note: "x".repeat(501) }],
    ["a note with control characters", { note: "a\u0000b" }],
    ["a proof id that is not an id", { proofId: "../files/1" }],
  ])("refuses %s, storing nothing", async (_name, change) => {
    const studentId = randomUUID();
    expect(await send(studentId, change)).toEqual({ ok: false, reason: "invalid" });
    expect(await studentRequests(database().db, studentId)).toEqual([]);
    expect(mails).toEqual([]);
  });

  it.each(HOSTILE_STRINGS)("keeps an injection-shaped note as plain data: %s", async (note) => {
    const studentId = randomUUID();
    expect((await send(studentId, { note })).ok).toBe(true);
    expect((await studentRequests(database().db, studentId))[0]?.note).toBe(note.trim());
  });

  it("refuses a Student id that is not an id", async () => {
    const sent = await sendPremiumRequest(deps(), {
      studentId: "nobody",
      entry: { choice: "1", proofId: randomUUID(), note: "" },
      address: "203.0.113.9",
      at: NOW,
      correlationId: "c",
    });
    expect(sent).toEqual({ ok: false, reason: "invalid" });
  });
});

describe("cancelling a waiting request (story 157)", () => {
  it("cancels the Student's own waiting request, and a new one may then be sent", async () => {
    const studentId = randomUUID();
    await send(studentId);
    const [waiting] = await studentRequests(database().db, studentId);
    const cancelled = await cancelPremiumRequest(
      database().db,
      studentId,
      { requestId: waiting?.id },
      days(1),
    );
    expect(cancelled).toEqual({ ok: true });
    const [request] = await studentRequests(database().db, studentId);
    expect(request).toMatchObject({ state: "cancelled", cancelledAt: days(1) });
    expect((await send(studentId)).ok).toBe(true);
  });

  it("answers not found for another Student's request, and leaves it waiting", async () => {
    const owner = randomUUID();
    await send(owner);
    const [waiting] = await studentRequests(database().db, owner);
    const refused = await cancelPremiumRequest(
      database().db,
      randomUUID(),
      { requestId: waiting?.id },
      NOW,
    );
    expect(refused).toEqual({ ok: false, reason: "not-found" });
    expect((await studentRequests(database().db, owner))[0]?.state).toBe("waiting");
  });

  it("answers not found for a request no longer waiting, an unknown id or bad input", async () => {
    const studentId = randomUUID();
    await send(studentId);
    const [waiting] = await studentRequests(database().db, studentId);
    const entry = { requestId: waiting?.id };
    await cancelPremiumRequest(database().db, studentId, entry, NOW);
    const db = database().db;
    expect(await cancelPremiumRequest(db, studentId, entry, NOW)).toEqual({
      ok: false,
      reason: "not-found",
    });
    for (const bad of [{ requestId: randomUUID() }, { requestId: "x" }, { ...entry, more: 1 }, 7])
      expect(await cancelPremiumRequest(db, studentId, bad, NOW)).toEqual({
        ok: false,
        reason: "not-found",
      });
  });
});

describe("a Student's requests (story 157)", () => {
  it("lists only the Student's own, newest first, with their outcome", async () => {
    const studentId = randomUUID();
    await send(studentId);
    const [first] = await studentRequests(database().db, studentId);
    await cancelPremiumRequest(database().db, studentId, { requestId: first?.id }, NOW);
    const later = await sendPremiumRequest(deps(), {
      studentId,
      entry: { choice: "1", proofId: await proofOf(studentId), note: "" },
      address: "203.0.113.9",
      at: days(1),
      correlationId: "c",
    });
    await send(randomUUID());
    const listed = await studentRequests(database().db, studentId);
    expect(listed.map((request) => request.state)).toEqual(["waiting", "cancelled"]);
    expect(later.ok && listed[0]?.id === later.requestId).toBe(true);
  });

  it("is empty for a Student id that is not an id", async () => {
    expect(await studentRequests(database().db, "nobody")).toEqual([]);
  });
});

describe("reading a proof back (story 164)", () => {
  it("is allowed to the Student who sent it and to an Admin, and to nobody else", async () => {
    const studentId = randomUUID();
    await send(studentId);
    const [request] = await studentRequests(database().db, studentId);
    const requestId = request?.id ?? "";
    const read = (userId: string, role: "student" | "admin") =>
      proofAddress(database().db, store.storage, { requestId, reader: { userId, role }, at: NOW });
    expect((await read(studentId, "student"))?.url).toBeTruthy();
    expect((await read(randomUUID(), "admin"))?.url).toBeTruthy();
    expect(await read(randomUUID(), "student")).toBeNull();
  });

  it("is null for an unknown request or an id that is not an id", async () => {
    const reader = { userId: randomUUID(), role: "admin" } as const;
    for (const requestId of [randomUUID(), "x"])
      expect(
        await proofAddress(database().db, store.storage, { requestId, reader, at: NOW }),
      ).toBeNull();
  });
});

describe("what covers a Student now, for the Tiers page (stories 152 to 154)", () => {
  it("is null on Basic", async () => {
    expect(await premiumCover(database().db, randomUUID(), NOW)).toBeNull();
  });

  it("is the Premium Period with its start and end, and whether a later one follows", async () => {
    const { db } = database();
    const studentId = randomUUID();
    const admin = randomUUID();
    await recordPremiumPeriod(db, {
      ...{ studentId, tierRank: 1, startsAt: days(-25), endsAt: days(5) },
      createdBy: admin,
    });
    expect(await premiumCover(db, studentId, NOW)).toEqual({
      rank: 1,
      trial: false,
      startsAt: days(-25),
      endsAt: days(5),
      renewed: false,
    });
    await recordPremiumPeriod(db, {
      ...{ studentId, tierRank: 1, startsAt: days(5), endsAt: days(35) },
      createdBy: admin,
    });
    expect((await premiumCover(db, studentId, NOW))?.renewed).toBe(true);
  });

  it("is a Trial when only a Trial covers the moment, and a Premium Period before a Trial", async () => {
    const { db } = database();
    const studentId = randomUUID();
    await recordTrial(db, { studentId, tierRank: 1, startsAt: days(-1), endsAt: days(2) });
    expect(await premiumCover(db, studentId, NOW)).toEqual({
      rank: 1,
      trial: true,
      startsAt: days(-1),
      endsAt: days(2),
      renewed: false,
    });
    await recordPremiumPeriod(db, {
      ...{ studentId, tierRank: 2, startsAt: days(-1), endsAt: days(29) },
      createdBy: randomUUID(),
    });
    expect(await premiumCover(db, studentId, NOW)).toMatchObject({ rank: 2, trial: false });
  });

  it("ends where a Premium Period was ended early", async () => {
    const { db } = database();
    const studentId = randomUUID();
    await recordPremiumPeriod(db, {
      ...{ studentId, tierRank: 1, startsAt: days(-5), endsAt: days(25) },
      ...{ createdBy: randomUUID(), endedEarlyAt: days(-1), endedEarlyReason: "upgrade" },
    });
    expect(await premiumCover(db, studentId, NOW)).toBeNull();
  });
});
