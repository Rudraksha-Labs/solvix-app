import { createRateLimiter, memoryRateLimitStore } from "@/lib/rate-limit";
import { randomUUID } from "node:crypto";

import type { AccountUser } from "@/modules/accounts";
import { approveRequest, keepProof, requestBanner, sendPremiumRequest } from "@/modules/premium";
import { freshTestDatabase } from "@tests/support/database";
import { fakeStorage } from "@tests/support/fake-storage";

import { requestBannerSeen } from "./actions";

// Ticket 38 (story 51): the Student's page records the banner of a decided Premium Request seen.
// Same origin, a strict schema, a logged-in Student, and only their own request.

vi.mock("@/lib/logger/shared", () => import("@tests/support/captured-logger"));
const request = vi.hoisted((): { headers: Headers; user: AccountUser | null } => ({
  headers: new Headers(),
  user: null,
}));
vi.mock("next/headers", () => ({ headers: () => Promise.resolve(request.headers) }));
vi.mock("../../_server/accounts", () => ({ currentUser: () => Promise.resolve(request.user) }));
const database = freshTestDatabase();
vi.mock("@/lib/db", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/db")>();
  return { ...real, getDatabase: () => database().db };
});

const ORIGIN = "http://localhost:3000";
const PDF = new TextEncoder().encode(
  "%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<<>>\n%%EOF\n",
);

async function* once(bytes: Uint8Array): AsyncGenerator<Uint8Array> {
  await Promise.resolve();
  yield bytes;
}

function person(role: AccountUser["role"]): AccountUser {
  return { id: randomUUID(), name: "Sita", email: "s@example.com", role, confirmed: true };
}

/** A Student whose request was approved a moment ago. */
async function approved(): Promise<{ student: AccountUser; requestId: string }> {
  const student = person("student");
  const db = database().db;
  const kept = await keepProof(db, fakeStorage().storage, {
    studentId: student.id,
    stream: once(PDF),
    at: new Date(),
  });
  if (!kept.ok) throw new Error("no proof");
  const sent = await sendPremiumRequest(
    {
      db,
      limiter: createRateLimiter(memoryRateLimitStore()),
      terms: () => Promise.resolve({ kind: "new", tierRank: 1, amount: 1500, tierName: "Plus" }),
      adminEmails: () => Promise.resolve([]),
      sendMail: () => Promise.resolve(),
    },
    {
      studentId: student.id,
      entry: { choice: "1", proofId: kept.fileId, note: "" },
      address: "203.0.113.9",
      at: new Date(),
      correlationId: "c",
    },
  );
  if (!sent.ok) throw new Error("not sent");
  await approveRequest(
    {
      db,
      tierNames: () => Promise.resolve(["Basic", "Plus", "Max"] as const),
      studentEmail: () => Promise.resolve(null),
      sendMail: () => Promise.resolve(),
    },
    { requestId: sent.requestId, adminId: randomUUID(), at: new Date(), correlationId: "c" },
  );
  return { student, requestId: sent.requestId };
}

beforeEach(() => {
  request.headers = new Headers({ origin: ORIGIN });
});

describe("recording the banner seen (story 51)", () => {
  it("records it for the Student's own request, once", async () => {
    const { student, requestId } = await approved();
    request.user = student;
    expect(await requestBannerSeen({ requestId })).toEqual({ ok: true, data: { seen: true } });
    expect(await requestBanner(database().db, student.id)).toBeNull();
    expect(await requestBannerSeen({ requestId })).toEqual({ ok: true, data: { seen: false } });
  });

  it("does nothing for another Student's request, a visitor or an Admin", async () => {
    const { student, requestId } = await approved();
    for (const user of [person("student"), null, person("admin")]) {
      request.user = user;
      expect(await requestBannerSeen({ requestId })).toEqual({ ok: true, data: { seen: false } });
    }
    expect(await requestBanner(database().db, student.id)).not.toBeNull();
  });

  it("refuses another origin, an id that is not one, and unknown fields", async () => {
    const { student, requestId } = await approved();
    request.user = student;
    expect(await requestBannerSeen({ requestId: "1 OR 1=1" })).toMatchObject({ ok: false });
    expect(await requestBannerSeen({ requestId, all: true })).toMatchObject({ ok: false });
    request.headers = new Headers({ origin: "https://evil.example" });
    expect(await requestBannerSeen({ requestId })).toMatchObject({ ok: false });
    expect(await requestBanner(database().db, student.id)).not.toBeNull();
  });
});
