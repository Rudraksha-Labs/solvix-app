import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";

import { freshTestDatabase } from "@tests/support/database";
import { createRateLimiter, memoryRateLimitStore } from "@/lib/rate-limit";

import {
  adminTicket,
  adminTickets,
  changeTicketStatus,
  oldestOpenTicket,
  openTicket,
  replyToTicket,
  type KeptContext,
  type SupportActor,
  type SupportDeps,
} from "./index";

// Ticket 42 (stories 184, 253 to 256; decisions 129 and 132): the Admin's side of Support. Every
// ticket listed, Open and In progress oldest first, then resolved ones newest first, filtered by
// status, subject or Student; one ticket with its conversation, its context with the Test, the
// screenshot and which Admin did each thing; and a ticket and its messages never deleted.

const database = freshTestDatabase();
const NOW = new Date("2026-12-05T06:00:00Z");
const later = (minutes: number): Date => new Date(NOW.getTime() + minutes * 60_000);
const ADMIN = { id: randomUUID(), role: "admin" } as const;
const OWN_ATTEMPT = randomUUID();
const KEPT: KeptContext = {
  testId: randomUUID(),
  testVersionId: randomUUID(),
  testTitle: "Reading Module Test 3",
  question: 7,
};

function deps(): SupportDeps {
  return {
    db: database().db,
    limiter: createRateLimiter(memoryRateLimitStore()),
    contextOf: (_studentId, claim) =>
      Promise.resolve(claim.attemptId === OWN_ATTEMPT ? KEPT : null),
  };
}

type Extra = { readonly subject?: string; readonly text?: string; readonly attempt?: boolean };

async function open(studentId: string, at: Date, extra: Extra = {}) {
  const opened = await openTicket(deps(), {
    studentId,
    entry: {
      subject: extra.subject ?? "result",
      text: extra.text ?? "The answer to question 7 is marked wrong.\nI wrote the same words.",
      context: {
        page: "/results/abc",
        browser: "Chrome on Android",
        width: 390,
        ...(extra.attempt === true ? { attemptId: OWN_ATTEMPT, question: 7 } : {}),
      },
    },
    address: `203.0.113.${String(Math.floor(at.getTime() / 60_000) % 250)}`,
    at,
  });
  if (!opened.ok) throw new Error(`not opened: ${opened.reason}`);
  return opened;
}

async function change(ticketId: string, to: "in-progress" | "open", at: Date) {
  const done = await changeTicketStatus(database().db, ADMIN, { ticketId, change: { to } }, at);
  if (!done.ok) throw new Error(done.reason);
}

async function resolve(ticketId: string, at: Date, by: SupportActor = ADMIN) {
  const done = await changeTicketStatus(
    database().db,
    by,
    { ticketId, change: { to: "resolved", note: "Fixed the key." } },
    at,
  );
  if (!done.ok) throw new Error(done.reason);
}

describe("the Admin's list of tickets (story 253)", () => {
  it("lists Open and In progress oldest first, then resolved ones newest first", async () => {
    const sita = randomUUID();
    const ids: string[] = [];
    for (const minute of [1, 2, 3, 4, 5]) ids.push((await open(sita, later(minute))).ticketId);
    await change(ids[1] ?? "", "in-progress", later(10));
    await resolve(ids[0] ?? "", later(11));
    await resolve(ids[3] ?? "", later(12));
    const rows = await adminTickets(database().db, { studentId: sita });
    expect(rows.map((row) => row.id)).toEqual([1, 2, 4, 3, 0].map((at) => ids[at]));
    expect(rows[0]).toMatchObject({
      id: ids[1],
      studentId: sita,
      subject: "result",
      status: "in-progress",
      title: "The answer to question 7 is marked wrong.",
      openedAt: later(2),
      resolvedAt: null,
      context: { page: "/results/abc", testTitle: null, question: null },
    });
    expect(rows.at(-1)?.resolvedAt).toEqual(later(11));
  });

  it("filters by status, by what a ticket is about, and by Student", async () => {
    const [ram, hari] = [randomUUID(), randomUUID()];
    const premium = await open(ram, later(20), { subject: "premium" });
    const account = await open(ram, later(21), { subject: "account" });
    await open(hari, later(22), { subject: "premium" });
    await change(account.ticketId, "in-progress", later(23));
    const numbers = async (filter: Parameters<typeof adminTickets>[1]) =>
      (await adminTickets(database().db, filter)).map((row) => row.number);
    expect(await numbers({ studentId: ram, subject: "premium" })).toEqual([premium.number]);
    expect(await numbers({ studentId: ram, status: "in-progress" })).toEqual([account.number]);
    expect(await numbers({ studentId: ram, status: "resolved" })).toEqual([]);
    expect(await numbers({ studentId: hari })).toHaveLength(1);
    expect((await numbers({ subject: "premium" })).length).toBeGreaterThanOrEqual(2);
  });

  it("answers nothing for a Student id that is not one", async () => {
    expect(await adminTickets(database().db, { studentId: "1 OR 1=1" })).toEqual([]);
  });
});

describe("the oldest open ticket, for the admin Overview (story 181)", () => {
  it("is the earliest opened of those Open or In progress; a resolved one is passed over", async () => {
    const [gita, mohan] = [randomUUID(), randomUUID()];
    const first = await open(gita, later(-900));
    const second = await open(mohan, later(-800), { text: "The timer stopped on question 3." });
    await change(second.ticketId, "in-progress", later(-700));
    expect(await oldestOpenTicket(database().db)).toMatchObject({
      number: first.number,
      studentId: gita,
      status: "open",
    });
    await resolve(first.ticketId, later(-600));
    expect(await oldestOpenTicket(database().db)).toMatchObject({
      number: second.number,
      studentId: mohan,
      status: "in-progress",
      title: "The timer stopped on question 3.",
      openedAt: later(-800),
    });
  });
});

describe("one ticket as an Admin sees it (stories 254 to 256)", () => {
  it("has the conversation with which Admin did each thing, and the context with the Test", async () => {
    const sita = { id: randomUUID(), role: "student" } as const;
    const opened = await open(sita.id, later(30), { attempt: true });
    const db = database().db;
    await change(opened.ticketId, "in-progress", later(31));
    const reply = { ticketId: opened.ticketId, text: "We are looking at it." };
    await replyToTicket(db, ADMIN, reply, later(32));
    await replyToTicket(db, sita, { ticketId: opened.ticketId, text: "Thanks." }, later(33));
    await resolve(opened.ticketId, later(34));
    const ticket = await adminTicket(db, opened.number);
    expect(ticket).toMatchObject({
      number: opened.number,
      studentId: sita.id,
      status: "resolved",
      screenshot: false,
      context: {
        page: "/results/abc",
        testId: KEPT.testId,
        testTitle: KEPT.testTitle,
        question: 7,
        browser: "Chrome on Android",
        width: 390,
      },
      resolved: { at: later(34), byId: ADMIN.id, byRole: "admin", note: "Fixed the key." },
    });
    expect(ticket?.messages.map((m) => [m.kind, m.event, m.byId, m.at])).toEqual([
      ["student", null, sita.id, later(30)],
      ["event", "in-progress", ADMIN.id, later(31)],
      ["admin", null, ADMIN.id, later(32)],
      ["student", null, sita.id, later(33)],
      ["event", "resolved", ADMIN.id, later(34)],
    ]);
    expect(ticket?.messages[2]?.text).toBe("We are looking at it.");
  });

  it("shows a Student's own resolution as theirs, and a reopened ticket as Open again", async () => {
    const sita = { id: randomUUID(), role: "student" } as const;
    const opened = await open(sita.id, later(40));
    await resolve(opened.ticketId, later(41), sita);
    expect((await adminTicket(database().db, opened.number))?.resolved).toMatchObject({
      byId: sita.id,
      byRole: "student",
    });
    await change(opened.ticketId, "open", later(42));
    const reopened = await adminTicket(database().db, opened.number);
    expect([reopened?.status, reopened?.resolved]).toEqual(["open", null]);
    expect(reopened?.messages.at(-1)).toMatchObject({ kind: "event", event: "reopened" });
  });

  it("answers null for an unknown number", async () => {
    expect(await adminTicket(database().db, 999_999)).toBeNull();
    expect(await adminTicket(database().db, Number.NaN)).toBeNull();
  });
});

describe("a ticket is never deleted (story 256)", () => {
  it("refuses deleting or emptying tickets and their messages, keeping every one", async () => {
    const opened = await open(randomUUID(), later(50));
    const db = database().db;
    const attempts = [
      sql`DELETE FROM ticket_messages WHERE ticket_id = ${opened.ticketId}`,
      sql`DELETE FROM support_tickets WHERE id = ${opened.ticketId}`,
      sql`TRUNCATE ticket_messages`,
      sql`TRUNCATE support_tickets CASCADE`,
    ];
    for (const statement of attempts) await expect(db.execute(statement)).rejects.toThrow();
    const kept = await adminTicket(db, opened.number);
    expect(kept?.messages).toHaveLength(1);
  });
});
