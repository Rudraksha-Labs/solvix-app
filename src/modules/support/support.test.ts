import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";
import sharp from "sharp";

import { freshTestDatabase } from "@tests/support/database";
import { fakeStorage, type FakeStorage } from "@tests/support/fake-storage";
import { HOSTILE_STRINGS } from "@tests/support/hostile-input";
import { createRateLimiter, memoryRateLimitStore } from "@/lib/rate-limit";
import { fileFacts } from "@/modules/files";
import { listNotifications, unreadCount } from "@/modules/notifications";

import {
  changeTicketStatus,
  keepScreenshot,
  openTicket,
  openTicketCount,
  readTicket,
  replyToTicket,
  screenshotAddress,
  studentTicket,
  studentTickets,
  type ClaimedContext,
  type KeptContext,
  type SupportDeps,
} from "./index";
import { steadyLimiter } from "@tests/support/steady-limiter";

// Ticket 41 (stories 165 to 172 and 271; spec, Support; decisions 129 and 132): a Student opens a
// support ticket with its context and an optional screenshot, follows it, replies, says it is
// fixed or reopens it; an Admin's reply and changes of status tell the Student, signed "Solvix
// Support"; the records keep which Admin did it; a Student reaches only their own.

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

let store: FakeStorage;
let claims: ClaimedContext[];

beforeEach(() => {
  store = fakeStorage();
  claims = [];
});

/** The Attempts and Question Bank seam, faked: only OWN_ATTEMPT is the Student's own. */
function deps(limit = steadyLimiter()): SupportDeps {
  return {
    db: database().db,
    limiter: limit,
    contextOf: (_studentId, claim) => {
      claims.push(claim);
      if (claim.attemptId !== OWN_ATTEMPT) return Promise.resolve(null);
      return Promise.resolve({ ...KEPT, question: claim.question ?? null });
    },
  };
}

function entry(extra: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    subject: "result",
    text: "The answer to question 7 is marked wrong\nbut I wrote the same words.",
    context: { page: "/results/abc", browser: "Chrome on Android", width: 390 },
    ...extra,
  };
}

async function open(studentId: string, extra: Record<string, unknown> = {}, at = NOW) {
  const opened = await openTicket(deps(), {
    studentId,
    entry: entry(extra),
    address: "203.0.113.9",
    at,
  });
  if (!opened.ok) throw new Error(`not opened: ${opened.reason}`);
  return opened;
}

const NO_SHOT = { ok: false, reason: "no-screenshot" } as const;

function tryOpen(studentId: string, extra: Record<string, unknown>) {
  return openTicket(deps(), { studentId, entry: entry(extra), address: "203.0.113.9", at: NOW });
}

async function* once(bytes: Uint8Array): AsyncGenerator<Uint8Array> {
  await Promise.resolve();
  yield bytes;
}

async function screenshotOf(studentId: string): Promise<string> {
  const png = await sharp({
    create: { width: 8, height: 6, channels: 3, background: "#7b5cff" },
  })
    .png()
    .toBuffer();
  const kept = await keepScreenshot(database().db, store.storage, {
    studentId,
    stream: once(new Uint8Array(png)),
    at: NOW,
  });
  if (!kept.ok) throw new Error(`refused: ${kept.reason}`);
  return kept.fileId;
}

async function anAdminNamed(name: string): Promise<string> {
  const email = `${randomUUID()}@example.com`;
  const { rows } = await database().db.execute<{ id: string }>(
    sql`INSERT INTO users (name, email, role, created_at, updated_at)
        VALUES (${name}, ${email}, 'admin', now(), now()) RETURNING id`,
  );
  return rows[0]?.id ?? "";
}

describe("opening a ticket (stories 166 to 168)", () => {
  it("opens it Open with its own number, the first line as its title and the message", async () => {
    const sita = randomUUID();
    const first = await open(sita);
    const second = await open(sita, {}, later(1));
    expect(second.number).toBe(first.number + 1);
    expect(first.number).toBeGreaterThanOrEqual(1001);
    const ticket = await studentTicket(database().db, sita, first.number);
    expect(ticket).toMatchObject({
      number: first.number,
      subject: "result",
      status: "open",
      title: "The answer to question 7 is marked wrong",
      screenshot: false,
      resolved: null,
    });
    expect(ticket?.messages).toEqual([
      expect.objectContaining({
        kind: "mine",
        by: "you",
        text: "The answer to question 7 is marked wrong\nbut I wrote the same words.",
      }),
    ]);
  });

  it("keeps the page and device, and a Test and question only when they are the Student's own", async () => {
    const sita = randomUUID();
    const own = await open(sita, {
      context: {
        page: "/results/x",
        attemptId: OWN_ATTEMPT,
        question: 7,
        browser: "Firefox on Windows",
        width: 1440,
      },
    });
    const forged = await open(sita, {
      context: {
        page: "/results/y",
        attemptId: randomUUID(),
        question: 3,
        browser: "Safari on iPhone",
        width: 390,
      },
    });
    const db = database().db;
    expect((await studentTicket(db, sita, own.number))?.context).toEqual({
      page: "/results/x",
      testTitle: "Reading Module Test 3",
      question: 7,
      browser: "Firefox on Windows",
      width: 1440,
    });
    expect((await studentTicket(db, sita, forged.number))?.context).toEqual({
      page: "/results/y",
      testTitle: null,
      question: null,
      browser: "Safari on iPhone",
      width: 390,
    });
    const { rows } = await db.execute<{ test_id: string | null; test_version_id: string | null }>(
      sql`SELECT test_id, test_version_id FROM support_tickets WHERE number = ${forged.number}`,
    );
    expect(rows[0]).toEqual({ test_id: null, test_version_id: null });
  });

  it("asks about no Test when the page names none", async () => {
    await open(randomUUID());
    expect(claims).toEqual([]);
  });

  it("refuses what is missing, too short, too long, of the wrong type or unknown, and stores nothing", async () => {
    const sita = randomUUID();
    const refused = [
      entry({ subject: undefined }),
      entry({ subject: "billing" }),
      entry({ text: "too short" }),
      entry({ text: "x".repeat(2001) }),
      entry({ text: 42 }),
      entry({ admin: true }),
      entry({ context: { page: "https://elsewhere.example", browser: "", width: 1 } }),
      entry({ context: { page: "/", browser: "", width: 1, extra: 1 } }),
      entry({ context: { page: "/", browser: "", width: 1, question: 0 } }),
      entry({ screenshotId: "not-an-id" }),
    ];
    for (const bad of refused) {
      const result = await openTicket(deps(), {
        studentId: sita,
        entry: bad,
        address: "203.0.113.9",
        at: NOW,
      });
      expect(result).toEqual({ ok: false, reason: "invalid" });
    }
    expect(await studentTickets(database().db, sita)).toEqual([]);
  });

  it("keeps injection-shaped text as plain text, exactly as written", async () => {
    const sita = randomUUID();
    for (const hostile of HOSTILE_STRINGS.filter((text) => text.trim().length >= 10)) {
      const opened = await open(sita, { text: hostile });
      const ticket = await studentTicket(database().db, sita, opened.number);
      expect(ticket?.messages[0]?.text).toBe(hostile.trim());
    }
  });

  it("keeps the Student's own screenshot with the ticket, and refuses another's or one used before", async () => {
    const sita = randomUUID();
    const shot = await screenshotOf(sita);
    const opened = await open(sita, { screenshotId: shot });
    expect((await studentTicket(database().db, sita, opened.number))?.screenshot).toBe(true);
    expect((await fileFacts(database().db, shot))?.attached).toBe(true);
    expect(await tryOpen(sita, { screenshotId: shot })).toEqual(NO_SHOT);
    const ramsShot = await screenshotOf(randomUUID());
    expect(await tryOpen(sita, { screenshotId: ramsShot })).toEqual(NO_SHOT);
  });

  it("refuses a screenshot that is not a picture, by its content", async () => {
    const kept = await keepScreenshot(database().db, store.storage, {
      studentId: randomUUID(),
      stream: once(new TextEncoder().encode("%PDF-1.4\n%%EOF\n")),
      at: NOW,
    });
    expect(kept).toEqual({ ok: false, reason: "wrong_type" });
  });

  it("slows a Student down after a few tickets in a short time (spec, Security)", async () => {
    const limiter = createRateLimiter(memoryRateLimitStore(), () => NOW);
    const sita = randomUUID();
    const results = [];
    for (let n = 0; n < 6; n += 1)
      results.push(
        await openTicket(deps(limiter), {
          studentId: sita,
          entry: entry(),
          address: "203.0.113.9",
          at: NOW,
        }),
      );
    expect(results.slice(0, 5).every((result) => result.ok)).toBe(true);
    expect(results[5]).toMatchObject({ ok: false, reason: "slow-down" });
    expect(await studentTickets(database().db, sita)).toHaveLength(5);
  });
});

describe("following a ticket on My tickets (story 169)", () => {
  it("lists the Student's tickets newest first with the first line and the last message", async () => {
    const sita = randomUUID();
    const older = await open(sita, {
      subject: "test",
      text: "The timer jumped ahead\nby two minutes.",
    });
    const newer = await open(
      sita,
      { subject: "premium", text: "My payment is not showing yet." },
      later(5),
    );
    await replyToTicket(
      database().db,
      ADMIN,
      { ticketId: older.ticketId, text: "We are looking." },
      later(6),
    );
    const list = await studentTickets(database().db, sita);
    expect(list.map((ticket) => ticket.number)).toEqual([newer.number, older.number]);
    expect(list[1]).toMatchObject({
      subject: "test",
      status: "open",
      title: "The timer jumped ahead",
      openedAt: NOW,
      last: { by: "support", text: "We are looking." },
    });
  });

  it("answers an empty list for a Student with none", async () => {
    expect(await studentTickets(database().db, randomUUID())).toEqual([]);
  });
});

describe("the Student's replies, This is fixed and Reopen (story 170)", () => {
  it("adds a reply while the ticket is not resolved", async () => {
    const sita = { id: randomUUID(), role: "student" } as const;
    const opened = await open(sita.id);
    const replied = await replyToTicket(
      database().db,
      sita,
      { ticketId: opened.ticketId, text: "  It happened again today.  " },
      later(1),
    );
    expect(replied).toEqual({ ok: true });
    const ticket = await studentTicket(database().db, sita.id, opened.number);
    expect(ticket?.messages.at(-1)).toMatchObject({
      kind: "mine",
      by: "you",
      text: "It happened again today.",
    });
  });

  it("resolves with This is fixed, then refuses a reply until it is reopened", async () => {
    const sita = { id: randomUUID(), role: "student" } as const;
    const opened = await open(sita.id);
    const db = database().db;
    expect(
      await changeTicketStatus(
        db,
        sita,
        { ticketId: opened.ticketId, change: { to: "resolved" } },
        later(1),
      ),
    ).toEqual({ ok: true });
    let ticket = await studentTicket(db, sita.id, opened.number);
    expect(ticket).toMatchObject({
      status: "resolved",
      resolved: { at: later(1), by: "you", note: null },
    });
    expect(
      await replyToTicket(db, sita, { ticketId: opened.ticketId, text: "More" }, later(2)),
    ).toEqual({ ok: false, reason: "refused" });
    expect(
      await changeTicketStatus(
        db,
        sita,
        { ticketId: opened.ticketId, change: { to: "open" } },
        later(3),
      ),
    ).toEqual({ ok: true });
    ticket = await studentTicket(db, sita.id, opened.number);
    expect(ticket).toMatchObject({ status: "open", resolved: null });
    expect(ticket?.messages.map((message) => [message.kind, message.event, message.by])).toEqual([
      ["mine", null, "you"],
      ["event", "resolved", "you"],
      ["event", "reopened", "you"],
    ]);
  });

  it("refuses a Student marking a ticket in progress, and a change that does not fit the status", async () => {
    const sita = { id: randomUUID(), role: "student" } as const;
    const opened = await open(sita.id);
    const db = database().db;
    expect(
      await changeTicketStatus(
        db,
        sita,
        { ticketId: opened.ticketId, change: { to: "in-progress" } },
        NOW,
      ),
    ).toEqual({ ok: false, reason: "refused" });
    expect(
      await changeTicketStatus(
        db,
        sita,
        { ticketId: opened.ticketId, change: { to: "open" } },
        NOW,
      ),
    ).toEqual({ ok: false, reason: "refused" });
  });

  it("refuses an empty, over-long or unknown-shaped reply", async () => {
    const sita = { id: randomUUID(), role: "student" } as const;
    const opened = await open(sita.id);
    const db = database().db;
    for (const bad of [
      { ticketId: opened.ticketId, text: "   " },
      { ticketId: opened.ticketId, text: "x".repeat(2001) },
      { ticketId: opened.ticketId, text: "fine", by: "admin" },
      { ticketId: "nope", text: "fine" },
    ])
      expect(await replyToTicket(db, sita, bad, NOW)).toEqual({ ok: false, reason: "invalid" });
  });
});

/** Everything the Student's pages and notifications are given, as one text. */
async function everythingShown(studentId: string): Promise<string> {
  const { db } = database();
  const tickets = await studentTickets(db, studentId);
  const opened = await Promise.all(tickets.map((row) => studentTicket(db, studentId, row.number)));
  return JSON.stringify([tickets, opened, await listNotifications(db, studentId)]);
}

/** Which Admin each Admin message of a ticket records. */
async function adminsRecorded(ticketId: string): Promise<string[]> {
  const { rows } = await database().db.execute<{ by_id: string }>(
    sql`SELECT by_id FROM ticket_messages WHERE ticket_id = ${ticketId} AND by_role = 'admin'
        ORDER BY created_at`,
  );
  return rows.map((row) => row.by_id);
}

/** An Admin replies, marks the ticket in progress and resolves it with a note. */
async function supportAnswers(
  admin: { id: string; role: "admin" },
  ticketId: string,
  note: string,
) {
  const { db } = database();
  await replyToTicket(db, admin, { ticketId, text: "Thanks, checking." }, later(1));
  await changeTicketStatus(db, admin, { ticketId, change: { to: "in-progress" } }, later(2));
  await changeTicketStatus(db, admin, { ticketId, change: { to: "resolved", note } }, later(3));
}

describe("Solvix Support's replies and changes tell the Student (stories 171 and 271)", () => {
  it("notifies the Student of a reply, In progress and a resolution with the note, each opening the ticket", async () => {
    const sita = randomUUID();
    const opened = await open(sita);
    await supportAnswers(ADMIN, opened.ticketId, "We fixed the <answer> list.");
    const news = await listNotifications(database().db, sita);
    const id = `ST-${String(opened.number)}`;
    expect(news.map((item) => [item.kind, item.title, item.link])).toEqual([
      ["support", `Solvix Support resolved ${id}`, `/tickets/${id}`],
      ["support", `Solvix Support is looking at ${id}`, `/tickets/${id}`],
      ["support", `Solvix Support replied to ${id}`, `/tickets/${id}`],
    ]);
    expect(news[0]?.text).toBe("We fixed the answer list.");
  });

  it("refuses an Admin resolving without a note", async () => {
    const opened = await open(randomUUID());
    expect(
      await changeTicketStatus(
        database().db,
        ADMIN,
        { ticketId: opened.ticketId, change: { to: "resolved", note: " " } },
        NOW,
      ),
    ).toEqual({ ok: false, reason: "refused" });
  });

  it("shows the Student every Admin reply, change and resolution as Solvix Support, never the Admin", async () => {
    const sita = randomUUID();
    const opened = await open(sita);
    const admin = { id: await anAdminNamed("Hari Admin-Secret"), role: "admin" } as const;
    await supportAnswers(admin, opened.ticketId, "Fixed.");
    const ticket = await studentTicket(database().db, sita, opened.number);
    expect(ticket?.messages.slice(1).map((message) => [message.kind, message.by])).toEqual([
      ["support", "support"],
      ["event", "support"],
      ["event", "support"],
    ]);
    expect(ticket?.resolved).toEqual({ at: later(3), by: "support", note: "Fixed." });
    const shown = await everythingShown(sita);
    expect([shown.includes(admin.id), shown.includes("Hari")]).toEqual([false, false]);
    expect(await adminsRecorded(opened.ticketId)).toEqual([admin.id, admin.id, admin.id]);
  });

  it("tells the Student nothing about their own changes", async () => {
    const sita = { id: randomUUID(), role: "student" } as const;
    const opened = await open(sita.id);
    await replyToTicket(
      database().db,
      sita,
      { ticketId: opened.ticketId, text: "More detail." },
      later(1),
    );
    await changeTicketStatus(
      database().db,
      sita,
      { ticketId: opened.ticketId, change: { to: "resolved" } },
      later(2),
    );
    expect(await listNotifications(database().db, sita.id)).toEqual([]);
  });

  it("marks the ticket's notifications read when the Student opens it", async () => {
    const sita = randomUUID();
    const opened = await open(sita);
    const other = await open(sita, {}, later(1));
    const db = database().db;
    await replyToTicket(db, ADMIN, { ticketId: opened.ticketId, text: "Hello" }, later(2));
    await replyToTicket(db, ADMIN, { ticketId: other.ticketId, text: "Hello" }, later(2));
    expect(await unreadCount(db, sita)).toBe(2);
    const read = await readTicket(db, sita, opened.number, later(3));
    expect(read?.number).toBe(opened.number);
    expect(await unreadCount(db, sita)).toBe(1);
  });
});

describe("a Student reaches only their own tickets and screenshots (story 172)", () => {
  it("answers nothing for another Student's ticket, and refuses changing it", async () => {
    const sita = randomUUID();
    const ram = { id: randomUUID(), role: "student" } as const;
    const opened = await open(sita);
    const db = database().db;
    expect(await studentTicket(db, ram.id, opened.number)).toBeNull();
    expect(await readTicket(db, ram.id, opened.number, NOW)).toBeNull();
    expect(await studentTickets(db, ram.id)).toEqual([]);
    expect(await replyToTicket(db, ram, { ticketId: opened.ticketId, text: "Hi" }, NOW)).toEqual({
      ok: false,
      reason: "not-found",
    });
    expect(
      await changeTicketStatus(
        db,
        ram,
        { ticketId: opened.ticketId, change: { to: "resolved" } },
        NOW,
      ),
    ).toEqual({ ok: false, reason: "not-found" });
    expect(await replyToTicket(db, ADMIN, { ticketId: randomUUID(), text: "Hi" }, NOW)).toEqual({
      ok: false,
      reason: "not-found",
    });
  });

  it("gives a short-lived screenshot address to its Student and an Admin only", async () => {
    const sita = randomUUID();
    const opened = await open(sita, { screenshotId: await screenshotOf(sita) });
    const plain = await open(sita, {}, later(1));
    const db = database().db;
    const address = (userId: string, role: "student" | "admin", number = opened.number) =>
      screenshotAddress(db, store.storage, { number, reader: { userId, role }, at: NOW });
    expect((await address(sita, "student"))?.url).toMatch(/^https?:/);
    expect((await address(ADMIN.id, "admin"))?.url).toMatch(/^https?:/);
    expect(await address(randomUUID(), "student")).toBeNull();
    expect(await address(sita, "student", plain.number)).toBeNull();
    expect(await address(sita, "student", 999_999)).toBeNull();
  });
});

describe("the count of open tickets (for the admin menu, ticket 42)", () => {
  it("counts the tickets that are Open or In progress", async () => {
    const db = database().db;
    const before = await openTicketCount(db);
    const sita = { id: randomUUID(), role: "student" } as const;
    const first = await open(sita.id);
    const second = await open(sita.id);
    await changeTicketStatus(
      db,
      ADMIN,
      { ticketId: first.ticketId, change: { to: "in-progress" } },
      NOW,
    );
    await changeTicketStatus(
      db,
      sita,
      { ticketId: second.ticketId, change: { to: "resolved" } },
      NOW,
    );
    expect(await openTicketCount(db)).toBe(before + 1);
  });
});
