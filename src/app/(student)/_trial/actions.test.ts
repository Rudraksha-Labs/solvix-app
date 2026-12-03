import { randomUUID } from "node:crypto";

import type { AccountUser } from "@/modules/accounts";
import { startTrial, studentTrial } from "@/modules/premium";
import { freshTestDatabase } from "@tests/support/database";

import { trialEndSeen } from "./actions";

// Ticket 15 (story 29): the line saying a Trial ended is shown once; the Student's page records
// it seen. Same origin, a strict schema, a logged-in Student, and only their own Trial.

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

const DAY = 24 * 60 * 60 * 1000;

function person(role: AccountUser["role"]): AccountUser {
  return { id: randomUUID(), name: "Sita", email: "s@example.com", role, confirmed: true };
}

/** A Student whose 3-day Trial ended yesterday. */
async function trialOver(): Promise<AccountUser> {
  const student = person("student");
  const at = new Date(Date.now() - 4 * DAY);
  await database().db.transaction((tx) =>
    startTrial(tx, {
      studentId: student.id,
      tierRank: 1,
      days: 3,
      at,
      consultancyLinkId: randomUUID(),
    }),
  );
  return student;
}

async function newsDue(studentId: string): Promise<boolean | undefined> {
  return (await studentTrial(database().db, studentId, new Date()))?.endNewsDue;
}

beforeEach(() => {
  request.headers = new Headers({ origin: "http://localhost:3000" });
});

describe("recording the Trial's end as seen (story 29)", () => {
  it("records it for the Student asking, once", async () => {
    const student = await trialOver();
    request.user = student;
    expect(await trialEndSeen({})).toEqual({ ok: true, data: { seen: true } });
    expect(await newsDue(student.id)).toBe(false);
    expect(await trialEndSeen({})).toEqual({ ok: true, data: { seen: false } });
  });

  it("refuses a visitor and an Admin, changing nothing", async () => {
    const student = await trialOver();
    for (const who of [null, person("admin")]) {
      request.user = who;
      expect(await trialEndSeen({})).toEqual({ ok: true, data: { seen: false } });
    }
    expect(await newsDue(student.id)).toBe(true);
  });

  it("refuses another origin, and any field (no Student id is ever sent)", async () => {
    const student = await trialOver();
    request.user = student;
    request.headers = new Headers({ origin: "https://evil.example" });
    expect(await trialEndSeen({})).toMatchObject({ ok: false });
    request.headers = new Headers({ origin: "http://localhost:3000" });
    expect(await trialEndSeen({ studentId: randomUUID() })).toMatchObject({ ok: false });
    expect(await trialEndSeen("seen")).toMatchObject({ ok: false });
    expect(await newsDue(student.id)).toBe(true);
  });
});
