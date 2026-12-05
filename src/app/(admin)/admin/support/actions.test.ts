import { sql } from "drizzle-orm";

import { createRateLimiter, memoryRateLimitStore } from "@/lib/rate-limit";
import type { AccountUser } from "@/modules/accounts";
import { listNotifications } from "@/modules/notifications";
import { adminTicket, openTicket, studentTicket } from "@/modules/support";
import { captured } from "@tests/support/captured-logger";
import { freshTestDatabase } from "@tests/support/database";
import { HOSTILE_STRINGS } from "@tests/support/hostile-input";

import {
  markTicketInProgressAction,
  reopenTicketAction,
  replyToTicketAction,
  resolveTicketAction,
} from "./actions";

// Ticket 42 (stories 255, 256 and 271; decisions 129 and 132): an Admin replies to a ticket,
// marks it in progress, resolves it with a note and reopens it. Each is kept with which Admin and
// when, and tells the Student signed "Solvix Support", never the Admin's name. Only an Admin may;
// a Student and a visitor get "not found"; another origin is refused; input is checked on the
// server; the log holds no reply, note or name.

vi.mock("@/lib/logger/shared", () => import("@tests/support/captured-logger"));
const request = vi.hoisted((): { headers: Headers; user: AccountUser | null } => ({
  headers: new Headers(),
  user: null,
}));
vi.mock("next/headers", () => ({ headers: () => Promise.resolve(request.headers) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("../../../_server/accounts", () => ({
  currentUser: () => Promise.resolve(request.user),
  appQueue: () => Promise.resolve({}),
}));
const database = freshTestDatabase();
vi.mock("@/lib/db", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/db")>();
  return { ...real, getDatabase: () => database().db };
});

const ORIGIN = "http://localhost:3000";
const NOT_FOUND = { ok: true, data: { problem: "not-found" } };
const OK = { ok: true, data: { ok: true } };
let counter = 0;

async function aUser(role: AccountUser["role"], name: string): Promise<AccountUser> {
  counter += 1;
  const email = `support${String(counter)}@example.com`;
  const { rows } = await database().db.execute<{ id: string }>(
    sql`INSERT INTO users (name, email, role, created_at, updated_at)
        VALUES (${name}, ${email}, ${role}, now(), now()) RETURNING id`,
  );
  return { id: rows[0]?.id ?? "", name, email, role, confirmed: true };
}

function form(values: Record<string, string>): FormData {
  const data = new FormData();
  Object.entries(values).forEach(([name, value]) => {
    data.set(name, value);
  });
  return data;
}

/** A Student with an Open ticket. */
async function aTicket(): Promise<{ student: AccountUser; ticketId: string; number: number }> {
  const student = await aUser("student", "Kabita Magar");
  const opened = await openTicket(
    {
      db: database().db,
      limiter: createRateLimiter(memoryRateLimitStore()),
      contextOf: () => Promise.resolve(null),
    },
    {
      studentId: student.id,
      entry: {
        subject: "test",
        text: "The recording stops after two minutes.",
        context: { page: "/tests", browser: "Firefox on Windows", width: 1440 },
      },
      address: "203.0.113.20",
      at: new Date(),
    },
  );
  if (!opened.ok) throw new Error("not opened");
  return { student, ticketId: opened.ticketId, number: opened.number };
}

const statusOf = async (number: number) => (await adminTicket(database().db, number))?.status;

let admin: AccountUser;

beforeEach(async () => {
  request.headers = new Headers({ origin: ORIGIN });
  admin = await aUser("admin", "Bikash Secretname");
  request.user = admin;
});

const REPLY = "We found the recording. Try again now.";
const NOTE = "Uploaded the full recording again.";

describe("an Admin answering a ticket (story 255)", () => {
  it("marks it in progress, replies, resolves it with a note and reopens it, each kept with who", async () => {
    const { ticketId, number } = await aTicket();
    expect(await markTicketInProgressAction(null, form({ ticketId }))).toEqual(OK);
    expect(await replyToTicketAction(null, form({ ticketId, text: REPLY }))).toEqual(OK);
    expect(await resolveTicketAction(null, form({ ticketId, note: NOTE }))).toEqual(OK);
    expect(await statusOf(number)).toBe("resolved");
    expect(await reopenTicketAction(null, form({ ticketId }))).toEqual(OK);
    const ticket = await adminTicket(database().db, number);
    expect(ticket?.status).toBe("open");
    expect(ticket?.messages.slice(1).map((m) => [m.kind, m.event, m.byId, m.text])).toEqual([
      ["event", "in-progress", admin.id, ""],
      ["admin", null, admin.id, REPLY],
      ["event", "resolved", admin.id, NOTE],
      ["event", "reopened", admin.id, ""],
    ]);
    expect(captured.text()).toContain("support ticket resolved");
    for (const secret of [REPLY, NOTE, "Bikash", "Kabita"])
      expect(captured.text()).not.toContain(secret);
  });

  it("tells the Student each, signed Solvix Support, never with the Admin's name (decision 132)", async () => {
    const { student, ticketId, number } = await aTicket();
    await markTicketInProgressAction(null, form({ ticketId }));
    await replyToTicketAction(null, form({ ticketId, text: "Looking now." }));
    await resolveTicketAction(null, form({ ticketId, note: "Fixed it." }));
    const notices = await listNotifications(database().db, student.id);
    expect(notices).toHaveLength(3);
    expect(notices.every((notice) => notice.title.includes("Solvix Support"))).toBe(true);
    const seen = JSON.stringify([notices, await studentTicket(database().db, student.id, number)]);
    expect([seen.includes("Bikash"), seen.includes(admin.id)]).toEqual([false, false]);
  });

  it("refuses what the ticket's status does not allow, changing nothing", async () => {
    const { ticketId, number } = await aTicket();
    const refused = { ok: true, data: { ok: false, reason: "refused" } };
    expect(await reopenTicketAction(null, form({ ticketId }))).toEqual(refused);
    await resolveTicketAction(null, form({ ticketId, note: "Done." }));
    expect(await markTicketInProgressAction(null, form({ ticketId }))).toEqual(refused);
    expect(await statusOf(number)).toBe("resolved");
  });

  it("answers not found for a ticket that does not exist", async () => {
    const ticketId = "7d4f0f5e-8f0e-4b8e-9a5e-1d2c3b4a5f6e";
    expect(await markTicketInProgressAction(null, form({ ticketId }))).toEqual({
      ok: true,
      data: { ok: false, reason: "not-found" },
    });
  });
});

describe("who may answer tickets (story 178)", () => {
  it.each([
    ["a visitor", null],
    ["a Student", "student"],
  ] as const)("refuses %s with not found, changing nothing", async (_who, role) => {
    const { ticketId, number } = await aTicket();
    request.user = role === null ? null : await aUser(role, "Ram Thapa");
    expect(await markTicketInProgressAction(null, form({ ticketId }))).toEqual(NOT_FOUND);
    expect(await replyToTicketAction(null, form({ ticketId, text: "Hi there" }))).toEqual(
      NOT_FOUND,
    );
    expect(await resolveTicketAction(null, form({ ticketId, note: "Done" }))).toEqual(NOT_FOUND);
    expect(await reopenTicketAction(null, form({ ticketId }))).toEqual(NOT_FOUND);
    const ticket = await adminTicket(database().db, number);
    expect([ticket?.status, ticket?.messages.length]).toEqual(["open", 1]);
  });

  it("refuses a change from another origin", async () => {
    const { ticketId, number } = await aTicket();
    request.headers = new Headers({ origin: "https://evil.example" });
    expect(await markTicketInProgressAction(null, form({ ticketId }))).toMatchObject({ ok: false });
    expect(await replyToTicketAction(null, form({ ticketId, text: "Hello" }))).toMatchObject({
      ok: false,
    });
    expect(await statusOf(number)).toBe("open");
  });
});

describe("refused input", () => {
  const resolves: readonly (readonly [string, Record<string, string>])[] = [
    ["a missing note", {}],
    ["a blank note", { note: "   " }],
    ["an over-long note", { note: "x".repeat(501) }],
    ["an unknown field", { note: "Done", by: "someone" }],
  ];

  it.each(resolves)("refuses resolving with %s", async (_case, values) => {
    const { ticketId, number } = await aTicket();
    expect((await resolveTicketAction(null, form({ ticketId, ...values })))?.ok).toBe(false);
    expect(await statusOf(number)).toBe("open");
  });

  const replies: readonly (readonly [string, Record<string, string>])[] = [
    ["a missing reply", {}],
    ["an over-long reply", { text: "x".repeat(2001) }],
    ["a ticket id that is not one", { ticketId: "1 OR 1=1", text: "Hello" }],
    ["an unknown field", { text: "Hello", byRole: "student" }],
  ];

  it.each(replies)("refuses a reply with %s", async (_case, values) => {
    const { ticketId, number } = await aTicket();
    expect((await replyToTicketAction(null, form({ ticketId, ...values })))?.ok).toBe(false);
    expect((await adminTicket(database().db, number))?.messages).toHaveLength(1);
  });

  it("keeps a reply shaped like markup or SQL as plain text, never run", async () => {
    const { ticketId, number } = await aTicket();
    const shaped = HOSTILE_STRINGS.filter((text) => !/\p{Cc}/u.test(text));
    for (const text of shaped)
      expect(await replyToTicketAction(null, form({ ticketId, text }))).toEqual(OK);
    const kept = (await adminTicket(database().db, number))?.messages.slice(1);
    expect(kept?.map((message) => message.text)).toEqual(shaped.map((text) => text.trim()));
  });
});
