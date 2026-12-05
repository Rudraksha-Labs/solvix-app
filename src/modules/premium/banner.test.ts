import { createRateLimiter, memoryRateLimitStore } from "@/lib/rate-limit";
import { randomUUID } from "node:crypto";

import { fakeStorage } from "@tests/support/fake-storage";
import { freshTestDatabase } from "@tests/support/database";

import {
  approveRequest,
  keepProof,
  recordBannerSeen,
  rejectRequest,
  requestBanner,
  sendPremiumRequest,
  type DecideDeps,
} from "./index";

// Ticket 38 (story 51): a decided Premium Request is a banner on the first Student page after
// the decision and never again once seen; a waiting request is never a banner.

const database = freshTestDatabase();
const NOW = new Date("2026-12-05T06:00:00Z");
const ADMIN = randomUUID();
const PDF = new TextEncoder().encode(
  "%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<<>>\n%%EOF\n",
);

async function* once(bytes: Uint8Array): AsyncGenerator<Uint8Array> {
  await Promise.resolve();
  yield bytes;
}

const deps = (): DecideDeps => ({
  db: database().db,
  tierNames: () => Promise.resolve(["Basic", "Plus", "Max"] as const),
  studentEmail: () => Promise.resolve(null),
  sendMail: () => Promise.resolve(),
});

async function asked(studentId: string): Promise<string> {
  const kept = await keepProof(database().db, fakeStorage().storage, {
    studentId,
    stream: once(PDF),
    at: NOW,
  });
  if (!kept.ok) throw new Error("no proof");
  const sent = await sendPremiumRequest(
    {
      db: database().db,
      limiter: createRateLimiter(memoryRateLimitStore()),
      terms: () => Promise.resolve({ kind: "new", tierRank: 2, amount: 2500, tierName: "Max" }),
      adminEmails: () => Promise.resolve([]),
      sendMail: () => Promise.resolve(),
    },
    {
      studentId,
      entry: { choice: "2", proofId: kept.fileId, note: "" },
      address: "203.0.113.9",
      at: NOW,
      correlationId: "c",
    },
  );
  if (!sent.ok) throw new Error("not sent");
  return sent.requestId;
}

const decision = { adminId: ADMIN, at: NOW, correlationId: "c" };

describe("the banner of a decided Premium Request (story 51)", () => {
  it("is never shown for a waiting request", async () => {
    const studentId = randomUUID();
    await asked(studentId);
    expect(await requestBanner(database().db, studentId)).toBeNull();
  });

  it("shows an approval with the Tier and the end, until it is seen, then never again", async () => {
    const studentId = randomUUID();
    const requestId = await asked(studentId);
    await approveRequest(deps(), { ...decision, requestId });
    expect(await requestBanner(database().db, studentId)).toEqual({
      requestId,
      state: "approved",
      kind: "new",
      tierRank: 2,
      endsAt: new Date("2027-01-05T06:00:00Z"),
    });
    expect(await recordBannerSeen(database().db, { studentId, requestId, at: NOW })).toBe(true);
    expect(await requestBanner(database().db, studentId)).toBeNull();
    expect(await recordBannerSeen(database().db, { studentId, requestId, at: NOW })).toBe(false);
  });

  it("shows a refusal, and only the latest of two unseen decisions", async () => {
    const studentId = randomUUID();
    const first = await asked(studentId);
    await rejectRequest(deps(), { ...decision, requestId: first, reason: "The amount is wrong" });
    const second = await asked(studentId);
    await rejectRequest(deps(), {
      ...decision,
      at: new Date(NOW.getTime() + 1000),
      requestId: second,
      reason: "Still the wrong amount",
    });
    expect(await requestBanner(database().db, studentId)).toMatchObject({
      requestId: second,
      state: "rejected",
      endsAt: null,
    });
    await recordBannerSeen(database().db, { studentId, requestId: second, at: NOW });
    expect(await requestBanner(database().db, studentId)).toBeNull();
  });

  it("cannot be marked seen by another Student", async () => {
    const studentId = randomUUID();
    const requestId = await asked(studentId);
    await approveRequest(deps(), { ...decision, requestId });
    expect(
      await recordBannerSeen(database().db, { studentId: randomUUID(), requestId, at: NOW }),
    ).toBe(false);
    expect(await recordBannerSeen(database().db, { studentId, requestId: "x", at: NOW })).toBe(
      false,
    );
    expect(await requestBanner(database().db, studentId)).not.toBeNull();
  });
});
