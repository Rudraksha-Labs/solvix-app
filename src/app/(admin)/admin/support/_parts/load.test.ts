import { sql } from "drizzle-orm";

import { createRateLimiter, memoryRateLimitStore } from "@/lib/rate-limit";
import { changeTicketStatus, openTicket, replyToTicket } from "@/modules/support";
import { freshTestDatabase } from "@tests/support/database";

import { studentSupportRows, supportPage } from "./load";

// Ticket 42 (stories 184 and 253 to 256): the Support page's rows and open ticket, with the
// Students' names and, on the admin side only, which Admin did each thing.

const database = freshTestDatabase();
const NOW = new Date("2026-12-05T06:00:00Z");
const later = (minutes: number): Date => new Date(NOW.getTime() + minutes * 60_000);
let counter = 0;

async function aUser(role: "student" | "admin", name: string): Promise<string> {
  counter += 1;
  const { rows } = await database().db.execute<{ id: string }>(
    sql`INSERT INTO users (name, email, role, created_at, updated_at)
        VALUES (${name}, ${`load${String(counter)}@example.com`}, ${role}, now(), now())
        RETURNING id`,
  );
  return rows[0]?.id ?? "";
}

async function aTicket(studentId: string, subject: string, at: Date) {
  const opened = await openTicket(
    {
      db: database().db,
      limiter: createRateLimiter(memoryRateLimitStore()),
      contextOf: () => Promise.resolve(null),
    },
    {
      studentId,
      entry: {
        subject,
        text: "The timer jumped forward by five minutes.",
        context: { page: "/results/abc", browser: "Safari on iPhone", width: 390 },
      },
      address: "203.0.113.30",
      at,
    },
  );
  if (!opened.ok) throw new Error("not opened");
  return opened;
}

/** Kabita's two tickets; an Admin, Bikash, replied to the first and resolved it. */
async function answeredByAnAdmin() {
  const kabita = await aUser("student", "Kabita Magar");
  const admin = { id: await aUser("admin", "Bikash Shrestha"), role: "admin" } as const;
  const first = await aTicket(kabita, "test", later(1));
  await aTicket(kabita, "premium", later(2));
  const db = database().db;
  await replyToTicket(db, admin, { ticketId: first.ticketId, text: "On it." }, later(3));
  const change = { ticketId: first.ticketId, change: { to: "resolved", note: "Fixed." } } as const;
  await changeTicketStatus(db, admin, change, later(4));
  return { kabita, first };
}

describe("the Support page's data (stories 253 to 256)", () => {
  it("names the Student on each row and the Admin in the open ticket's conversation", async () => {
    const { kabita, first } = await answeredByAnAdmin();
    const data = await supportPage(database().db, { open: first.number }, later(60));
    expect(data?.open).toBe(1);
    expect(data?.rows.map((row) => [row.student, row.status, row.age])).toEqual([
      ["Kabita Magar", "open", "58 min"],
      ["Kabita Magar", "resolved", "59 min"],
    ]);
    expect(data?.detail).toMatchObject({
      numberText: `ST-${String(first.number)}`,
      student: { id: kabita, name: "Kabita Magar" },
      from: "A Result",
      device: "Safari on iPhone, 390 px wide",
      testHref: null,
      screenshotHref: null,
      resolved: { note: "Fixed." },
      listHref: "/admin/support",
    });
    expect(data?.detail?.resolved?.line).toMatch(/^Resolved by Bikash Shrestha, /);
    expect(data?.detail?.messages.map((m) => [m.kind, m.who, m.text])).toEqual([
      ["student", "Kabita Magar", "The timer jumped forward by five minutes."],
      ["admin", "Bikash Shrestha", "On it."],
      ["event", "Bikash Shrestha", "Resolved: Fixed."],
    ]);
  });

  it("filters the rows, opens the first when none is asked for, and refuses an unknown one", async () => {
    const ram = await aUser("student", "Ram Thapa");
    const ticket = await aTicket(ram, "account", later(10));
    const db = database().db;
    const filtered = await supportPage(db, { subject: "account" }, later(11));
    expect(filtered?.rows.map((row) => row.number)).toEqual([`ST-${String(ticket.number)}`]);
    expect(filtered?.rows[0]?.href).toBe(
      `/admin/support?subject=account&open=ST-${String(ticket.number)}`,
    );
    expect(filtered?.detail?.id).toBe(ticket.ticketId);
    expect(filtered?.detail?.listHref).toBe("/admin/support?subject=account");
    expect((await supportPage(db, { status: "in-progress" }, later(11)))?.detail).toBeNull();
    expect(await supportPage(db, { open: 999_999 }, later(11))).toBeNull();
  });

  it("lists one Student's tickets for their page", async () => {
    const hari = await aUser("student", "Hari Rai");
    const ticket = await aTicket(hari, "other", later(20));
    const rows = await studentSupportRows(database().db, { id: hari, name: "Hari Rai" }, later(21));
    expect(rows).toEqual([
      expect.objectContaining({
        number: `ST-${String(ticket.number)}`,
        href: `/admin/support?open=ST-${String(ticket.number)}`,
        student: "Hari Rai",
        subject: "Something else",
        status: "open",
      }),
    ]);
  });
});
