import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";
import sharp from "sharp";

import { captured } from "@tests/support/captured-logger";
import { freshTestDatabase } from "@tests/support/database";
import { fakeStorage, type FakeStorage } from "@tests/support/fake-storage";
import { HOSTILE_STRINGS } from "@tests/support/hostile-input";
import type { AccountUser } from "@/modules/accounts";
import { changeTicketStatus, studentTicket, studentTickets } from "@/modules/support";

import { POST as uploadScreenshot } from "../../api/uploads/screenshots/route";
import { GET as openScreenshot } from "../../api/support-tickets/[number]/screenshot/route";
import { openMyTicket } from "../_help/actions";
import { markMyTicketFixed, reopenMyTicket, replyToMyTicket } from "./actions";

// Ticket 41: the screenshot's upload address, "Report a problem", a Student's reply, "This is
// fixed" and "Reopen", and the screenshot's read address. Only a logged-in Student may upload and
// open a ticket, only their own ticket is touched, another origin is refused, unknown fields are
// refused, and nothing the Student wrote or attached is logged.

vi.mock("@/lib/logger/shared", () => import("@tests/support/captured-logger"));
const request = vi.hoisted((): { headers: Headers; user: AccountUser | null } => ({
  headers: new Headers(),
  user: null,
}));
vi.mock("next/headers", () => ({ headers: () => Promise.resolve(request.headers) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("../../_server/accounts", () => ({
  currentUser: () => Promise.resolve(request.user),
  appQueue: () => Promise.resolve({}),
}));
const database = freshTestDatabase();
vi.mock("@/lib/db", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/db")>();
  return { ...real, getDatabase: () => database().db };
});
const store = vi.hoisted((): { current: FakeStorage | null } => ({ current: null }));
vi.mock("@/modules/files", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/modules/files")>();
  return { ...real, fileStorage: () => store.current?.storage ?? real.fileStorage() };
});

const ORIGIN = "http://localhost:3000";
const NO_PARAMS = { params: Promise.resolve({}) };
const TEXT = "The recording in Part 2 stopped and never came back.";
const CONTEXT = { page: "/results/x", browser: "Chrome on Android", width: 390 };
let counter = 0;
let png: Uint8Array;

async function aUser(role: AccountUser["role"]): Promise<AccountUser> {
  counter += 1;
  const email = `support${String(counter)}-${randomUUID()}@example.com`;
  const { rows } = await database().db.execute<{ id: string }>(
    sql`INSERT INTO users (name, email, role, created_at, updated_at)
        VALUES ('Sita Gurung', ${email}, ${role}, now(), now()) RETURNING id`,
  );
  return { id: rows[0]?.id ?? "", name: "Sita Gurung", email, role, confirmed: true };
}

function upload(body: Uint8Array, headers: Record<string, string> = {}): Promise<Response> {
  return uploadScreenshot(
    new Request(`${ORIGIN}/api/uploads/screenshots`, {
      method: "POST",
      headers: { origin: ORIGIN, "content-type": "image/png", ...headers },
      body: body.slice(),
    }),
    NO_PARAMS,
  );
}

async function screenshotId(): Promise<string> {
  const body: unknown = await (await upload(png)).json();
  if (typeof body !== "object" || body === null || !("screenshotId" in body))
    throw new Error("no id");
  return String(body.screenshotId);
}

function openShot(number: string): Promise<Response> {
  return openScreenshot(new Request(`${ORIGIN}/api/support-tickets/${number}/screenshot`), {
    params: Promise.resolve({ number }),
  });
}

/** Opens a ticket for the logged-in Student; answers its id and number. */
async function opened(extra: Record<string, unknown> = {}) {
  const result = await openMyTicket({ subject: "test", text: TEXT, context: CONTEXT, ...extra });
  if (!result.ok || !result.data.ok) throw new Error("not opened");
  return { ticketId: result.data.ticketId, number: result.data.number };
}

beforeAll(async () => {
  png = new Uint8Array(
    await sharp({ create: { width: 8, height: 6, channels: 3, background: "#7b5cff" } })
      .png()
      .toBuffer(),
  );
});

beforeEach(async () => {
  store.current = fakeStorage();
  request.user = await aUser("student");
  // each test from its own address, so the per-address limit is counted for one test only
  request.headers = new Headers({
    origin: ORIGIN,
    "x-forwarded-for": `198.51.100.${String(counter % 250)}`,
  });
});

describe("uploading a screenshot (story 166)", () => {
  it("keeps a picture for the logged-in Student and answers its id", async () => {
    const response = await upload(png);
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ kept: true });
  });

  it("refuses what is not a picture, by its content, with what to do", async () => {
    const response = await upload(new TextEncoder().encode("<svg onload=alert(1)></svg>"));
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      kept: false,
      problem: "Attach a picture: PNG, JPG or WebP.",
    });
  });

  it("refuses a file over 5 MB and a type it does not take", async () => {
    expect((await upload(new Uint8Array(5 * 1024 * 1024 + 1))).status).toBe(413);
    expect((await upload(png, { "content-type": "application/pdf" })).status).toBe(400);
  });

  it("answers not found to a visitor and to an Admin, and refuses another origin", async () => {
    request.user = null;
    expect((await upload(png)).status).toBe(404);
    request.user = await aUser("admin");
    expect((await upload(png)).status).toBe(404);
    request.user = await aUser("student");
    expect((await upload(png, { origin: "https://evil.example" })).status).toBe(403);
  });
});

describe("Report a problem (stories 166 to 168)", () => {
  it("opens a ticket for the Student, Open, with a screenshot, and logs its number only", async () => {
    const { number } = await opened({ screenshotId: await screenshotId() });
    const ticket = await studentTicket(database().db, request.user?.id ?? "", number);
    expect(ticket).toMatchObject({ status: "open", subject: "test", screenshot: true });
    expect(captured.text()).toContain('"number"');
    expect(captured.text()).not.toContain(TEXT);
  });

  it.each(HOSTILE_STRINGS.filter((text) => text.trim().length >= 10))(
    "keeps injection-shaped text as data and out of the log: %s",
    async (text) => {
      const result = await openMyTicket({ subject: "other", text, context: CONTEXT });
      expect(result).toMatchObject({ ok: true, data: { ok: true } });
      expect(captured.text()).not.toContain(text.trim());
    },
  );

  it.each([
    ["no subject", { text: TEXT, context: CONTEXT }],
    ["too short a text", { subject: "test", text: "short", context: CONTEXT }],
    ["an over-long text", { subject: "test", text: "t".repeat(2001), context: CONTEXT }],
    ["a wrong type", { subject: "test", text: 12, context: CONTEXT }],
    ["no context", { subject: "test", text: TEXT }],
  ])("refuses %s", async (_name, entry) => {
    expect(await openMyTicket(entry)).toMatchObject({
      ok: false,
      error: { code: "invalid_input" },
    });
  });

  it("refuses unknown fields, storing nothing", async () => {
    const result = await openMyTicket({
      subject: "test",
      text: TEXT,
      context: CONTEXT,
      status: "resolved",
    });
    expect(result).toMatchObject({ ok: false, error: { code: "unknown_fields" } });
    expect(await studentTickets(database().db, request.user?.id ?? "")).toEqual([]);
  });

  it("refuses a visitor and an Admin alike, and another origin", async () => {
    const entry = { subject: "test", text: TEXT, context: CONTEXT };
    const refused = { ok: true, data: { ok: false, reason: "invalid" } };
    request.user = null;
    expect(await openMyTicket(entry)).toEqual(refused);
    request.user = await aUser("admin");
    expect(await openMyTicket(entry)).toEqual(refused);
    request.user = await aUser("student");
    request.headers = new Headers({ origin: "https://evil.example" });
    expect(await openMyTicket(entry)).toMatchObject({ ok: false, error: { code: "forbidden" } });
  });

  it("slows a Student down after five tickets in an hour", async () => {
    for (let n = 0; n < 5; n += 1) await opened();
    expect(await openMyTicket({ subject: "test", text: TEXT, context: CONTEXT })).toMatchObject({
      ok: true,
      data: { ok: false, reason: "slow-down" },
    });
  });
});

describe("a Student's own ticket (story 170)", () => {
  it("replies, marks it fixed, then reopens it", async () => {
    const { ticketId, number } = await opened();
    const ok = { ok: true, data: { ok: true } };
    expect(await replyToMyTicket({ ticketId, text: "It happened again." })).toEqual(ok);
    expect(await markMyTicketFixed({ ticketId })).toEqual(ok);
    expect(await replyToMyTicket({ ticketId, text: "More" })).toEqual({
      ok: true,
      data: { ok: false, reason: "refused" },
    });
    expect(await reopenMyTicket({ ticketId })).toEqual(ok);
    const ticket = await studentTicket(database().db, request.user?.id ?? "", number);
    expect(ticket?.status).toBe("open");
    expect(captured.text()).not.toContain("It happened again.");
  });

  it("answers not found for another Student's ticket", async () => {
    const { ticketId } = await opened();
    request.user = await aUser("student");
    const notFound = { ok: true, data: { ok: false, reason: "not-found" } };
    expect(await replyToMyTicket({ ticketId, text: "Hello there" })).toEqual(notFound);
    expect(await markMyTicketFixed({ ticketId })).toEqual(notFound);
    expect(await reopenMyTicket({ ticketId })).toEqual(notFound);
  });

  it("refuses unknown fields and another origin", async () => {
    const { ticketId } = await opened();
    expect(await markMyTicketFixed({ ticketId, note: "x" })).toMatchObject({
      ok: false,
      error: { code: "unknown_fields" },
    });
    request.headers = new Headers({ origin: "https://evil.example" });
    expect(await reopenMyTicket({ ticketId })).toMatchObject({
      ok: false,
      error: { code: "forbidden" },
    });
  });
});

describe("reading a screenshot back (story 172)", () => {
  it("sends the Student and an Admin on to it, and nobody else", async () => {
    const { number } = await opened({ screenshotId: await screenshotId() });
    const id = `ST-${String(number)}`;
    expect((await openShot(id)).status).toBe(303);
    request.user = await aUser("admin");
    expect((await openShot(id)).status).toBe(303);
    request.user = await aUser("student");
    expect((await openShot(id)).status).toBe(404);
    request.user = null;
    expect((await openShot(id)).status).toBe(404);
  });

  it("answers not found for a ticket without one, and refuses a number that is not one", async () => {
    const { ticketId, number } = await opened();
    await changeTicketStatus(
      database().db,
      { id: request.user?.id ?? "", role: "student" },
      { ticketId, change: { to: "resolved" } },
      new Date(),
    );
    expect((await openShot(`ST-${String(number)}`)).status).toBe(404);
    expect((await openShot("../x")).status).toBe(400);
  });
});
