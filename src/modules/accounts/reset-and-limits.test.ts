import { eq } from "drizzle-orm";

import { createRateLimiter, postgresRateLimitStore } from "@/lib/rate-limit";
import { freshTestDatabase } from "@tests/support/database";
import { HOSTILE_STRINGS } from "@tests/support/hostile-input";
import { memoryLogger, type MemoryLogger } from "@tests/support/memory-logger";

import {
  createAccounts,
  memoryCookieJar,
  type AccountMail,
  type Accounts,
  type RequestContext,
} from "./index";
import { sessions, users, verifications } from "./tables";

/**
 * Ticket 07: a forgotten password reset with an emailed 6-digit code (stories 12 and 13), and
 * tries slowed down by account and by network address (story 14). The limits are counted in
 * PostgreSQL, as in the application; the tests move the clock instead of waiting.
 */

const database = freshTestDatabase();
const CORRELATION_ID = "7d1c2b3a-4e5f-4a6b-8c7d-9e0f1a2b3c4d";
const PASSWORD = "correct-horse-1";
const NEW_PASSWORD = "brand-new-horse-2";
const MINUTE_MS = 60_000;

type Sent = { readonly to: string; readonly message: AccountMail };

let accounts: Accounts;
let sent: Sent[];
let memory: MemoryLogger;
let counter = 0;
let addressCounter = 0;

beforeEach(() => {
  sent = [];
  memory = memoryLogger();
  accounts = createAccounts({
    db: database().db,
    secret: "solvix-test-session-secret-not-real-0002",
    appUrl: "http://localhost:3000",
    logger: memory.logger,
    limiter: createRateLimiter(postgresRateLimitStore(database().db)),
    sendMail: (to, message) => {
      sent.push({ to, message });
      return Promise.resolve();
    },
  });
});

afterEach(() => {
  vi.useRealTimers();
});

function newEmail(): string {
  counter += 1;
  return `reset${String(counter)}@example.com`;
}

/** Each test comes from its own network address unless it names one. */
function newAddress(): string {
  addressCounter += 1;
  return `198.51.100.${String(addressCounter)}`;
}

function browser(address = newAddress()): RequestContext {
  return {
    headers: new Headers({ "cf-connecting-ip": address }),
    cookies: memoryCookieJar(),
    correlationId: CORRELATION_ID,
  };
}

function lastCode(to: string, template: AccountMail["template"]): string {
  const mail = sent.filter((item) => item.to === to && item.message.template === template).at(-1);
  if (mail === undefined || !("code" in mail.message.data)) throw new Error("no code was sent");
  return mail.message.data.code;
}

async function student(email = newEmail()): Promise<string> {
  const from = browser();
  expect(await accounts.signUp({ name: "Sita Gurung", email, password: PASSWORD }, from)).toEqual({
    ok: true,
    email,
  });
  const code = lastCode(email, "confirm-code");
  expect(await accounts.confirmEmail({ email, code }, browser())).toEqual({ ok: true });
  return email;
}

async function loggedIn(email: string, password = PASSWORD): Promise<RequestContext> {
  const context = browser();
  expect(await accounts.logIn({ email, password }, context)).toEqual({ ok: true, role: "student" });
  return context;
}

async function sessionsOf(email: string): Promise<readonly { id: string }[]> {
  return database()
    .db.select({ id: sessions.id })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(eq(users.email, email));
}

async function resetCode(email: string): Promise<string> {
  expect(await accounts.requestPasswordReset({ email }, browser())).toEqual({ ok: true, email });
  return lastCode(email, "reset-code");
}

describe("asking for a reset code (story 12)", () => {
  it("emails a 6-digit code to a Student's address, kept hashed", async () => {
    const email = await student();
    const code = await resetCode(email);
    expect(code).toMatch(/^\d{6}$/);
    const rows = await database().db.select().from(verifications);
    const mine = rows.filter((row) => row.identifier.endsWith(email));
    expect(mine.length).toBeGreaterThan(0);
    expect(mine.every((row) => !row.value.includes(code))).toBe(true);
  });

  it("answers the same for an address with no account, and sends nothing", async () => {
    const email = newEmail();
    expect(await accounts.requestPasswordReset({ email: email.toUpperCase() }, browser())).toEqual({
      ok: true,
      email,
    });
    expect(sent).toEqual([]);
  });

  it("sends nothing to a switched-off account, with the same answer", async () => {
    const email = await student();
    await database().db.update(users).set({ active: false }).where(eq(users.email, email));
    sent = [];
    expect(await accounts.requestPasswordReset({ email }, browser())).toEqual({ ok: true, email });
    expect(sent).toEqual([]);
  });

  it.each<[string, Record<string, unknown>]>([
    ["not an email", { email: "not-an-email" }],
    ["an unknown field", { email: "a@example.com", role: "admin" }],
    ["a missing email", {}],
    ["a number", { email: 42 }],
    ["an over-long email", { email: `${"a".repeat(250)}@example.com` }],
    ...HOSTILE_STRINGS.map((hostile): [string, Record<string, unknown>] => [
      `the email ${hostile}`,
      { email: hostile },
    ]),
  ])("refuses %s, sending nothing and repeating nothing", async (_case, input) => {
    expect(await accounts.requestPasswordReset(input, browser())).toEqual({
      ok: false,
      reason: "invalid",
    });
    expect(sent).toEqual([]);
    for (const value of Object.values(input)) expect(memory.text()).not.toContain(String(value));
  });
});

describe("choosing a new password with the code (stories 12 and 13)", () => {
  it("changes the password and logs this browser in: the old password stops working", async () => {
    const email = await student();
    const code = await resetCode(email);
    const context = browser();
    expect(await accounts.resetPassword({ email, code, password: NEW_PASSWORD }, context)).toEqual({
      ok: true,
    });
    expect(await accounts.currentUser(context)).toMatchObject({ email, confirmed: true });
    expect(await accounts.logIn({ email, password: PASSWORD }, browser())).toEqual({
      ok: false,
      reason: "no-match",
    });
    await loggedIn(email, NEW_PASSWORD);
  });

  it("logs the Student out everywhere else (story 13)", async () => {
    const email = await student();
    const devices = [await loggedIn(email), await loggedIn(email)];
    const here = browser();
    const input = { email, code: await resetCode(email), password: NEW_PASSWORD };
    await accounts.resetPassword(input, here);
    for (const device of devices) expect(await accounts.currentUser(device)).toBeNull();
    expect(await accounts.currentUser(here)).not.toBeNull();
    expect(await sessionsOf(email)).toHaveLength(1);
  });

  it("works once only", async () => {
    const email = await student();
    const code = await resetCode(email);
    await accounts.resetPassword({ email, code, password: NEW_PASSWORD }, browser());
    expect(
      await accounts.resetPassword({ email, code, password: "a-third-password" }, browser()),
    ).toEqual({ ok: false, reason: "wrong" });
  });

  it("refuses a wrong code and keeps the old password", async () => {
    const email = await student();
    const code = await resetCode(email);
    const wrong = code === "000000" ? "111111" : "000000";
    expect(
      await accounts.resetPassword({ email, code: wrong, password: NEW_PASSWORD }, browser()),
    ).toEqual({ ok: false, reason: "wrong" });
    await loggedIn(email);
  });

  it("stops taking a code after five wrong tries", async () => {
    const email = await student();
    const code = await resetCode(email);
    const wrong = code === "000000" ? "111111" : "000000";
    for (let tries = 0; tries < 5; tries += 1)
      await accounts.resetPassword({ email, code: wrong, password: NEW_PASSWORD }, browser());
    expect(
      await accounts.resetPassword({ email, code, password: NEW_PASSWORD }, browser()),
    ).toMatchObject({ ok: false });
    await loggedIn(email);
  });

  it("is valid for 30 minutes", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const email = await student();
    const code = await resetCode(email);
    vi.setSystemTime(Date.now() + 31 * MINUTE_MS);
    expect(
      await accounts.resetPassword({ email, code, password: NEW_PASSWORD }, browser()),
    ).toEqual({ ok: false, reason: "expired" });
  });

  it("is not the email confirmation code, and that code does not reset", async () => {
    const email = newEmail();
    await accounts.signUp({ name: "Sita Gurung", email, password: PASSWORD }, browser());
    const code = lastCode(email, "confirm-code");
    expect(
      await accounts.resetPassword({ email, code, password: NEW_PASSWORD }, browser()),
    ).toEqual({ ok: false, reason: "wrong" });
  });

  it("answers an address with no account as it answers a wrong code", async () => {
    const input = { email: newEmail(), code: "123456", password: NEW_PASSWORD };
    expect(await accounts.resetPassword(input, browser())).toEqual({ ok: false, reason: "wrong" });
  });

  it.each<[string, Record<string, unknown>]>([
    ["a short password", { password: "short" }],
    ["an over-long password", { password: "x".repeat(129) }],
    ["a code that is not 6 digits", { code: "12ab56" }],
    ["an unknown field", { role: "admin" }],
    ["a number for a password", { password: 1234567890123 }],
    ...HOSTILE_STRINGS.map((hostile): [string, Record<string, unknown>] => [
      `the code ${hostile}`,
      { code: hostile },
    ]),
  ])("refuses %s and keeps the old password", async (_case, change) => {
    const email = await student();
    const code = await resetCode(email);
    const input = { email, code, password: NEW_PASSWORD, ...change };
    expect(await accounts.resetPassword(input, browser())).toEqual({
      ok: false,
      reason: "invalid",
    });
    await loggedIn(email);
  });

  it("never logs a password, a code or an email", async () => {
    const email = await student();
    const code = await resetCode(email);
    await accounts.resetPassword({ email, code: "999999", password: NEW_PASSWORD }, browser());
    await accounts.resetPassword({ email, code, password: NEW_PASSWORD }, browser());
    for (const secret of [PASSWORD, NEW_PASSWORD, code, email]) {
      expect(memory.text()).not.toContain(secret);
    }
  });
});

describe("too many tries are slowed down for a while (story 14)", () => {
  const slowed = { ok: false, reason: "slow-down" };

  it("logging in: an account after 10 tries in 15 minutes, from any address, then again after", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-02T10:00:00Z"));
    const email = await student();
    for (let tries = 0; tries < 10; tries += 1)
      await accounts.logIn({ email, password: "wrong-password-1" }, browser());
    const refused = await accounts.logIn({ email, password: PASSWORD }, browser());
    expect(refused).toEqual({ ...slowed, retryAfterSeconds: 900 });
    vi.setSystemTime(new Date("2026-12-02T10:15:00Z"));
    await loggedIn(email);
  });

  it("logging in: an address after 30 tries in 15 minutes, whichever accounts", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-02T11:00:00Z"));
    const address = newAddress();
    for (let tries = 0; tries < 30; tries += 1)
      await accounts.logIn({ email: newEmail(), password: PASSWORD }, browser(address));
    const email = await student();
    const context = browser(address);
    expect(await accounts.logIn({ email, password: PASSWORD }, context)).toMatchObject(slowed);
    expect(await accounts.currentUser(context)).toBeNull();
  });

  it("signing up: an address after 10 accounts in an hour, making no account", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-02T12:00:00Z"));
    const address = newAddress();
    for (let tries = 0; tries < 10; tries += 1) {
      const input = { name: "Sita Gurung", email: newEmail(), password: PASSWORD };
      await accounts.signUp(input, browser(address));
    }
    const email = newEmail();
    const input = { name: "Sita Gurung", email, password: PASSWORD };
    expect(await accounts.signUp(input, browser(address))).toEqual({
      ...slowed,
      retryAfterSeconds: 3600,
    });
    expect(await database().db.select().from(users).where(eq(users.email, email))).toEqual([]);
    vi.setSystemTime(new Date("2026-12-02T13:00:00Z"));
    expect(await accounts.signUp(input, browser(address))).toEqual({ ok: true, email });
  });

  it("entering a code: an account after 10 codes in 15 minutes, even the right one", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-02T14:00:00Z"));
    const email = newEmail();
    await accounts.signUp({ name: "Sita Gurung", email, password: PASSWORD }, browser());
    for (let tries = 0; tries < 10; tries += 1)
      await accounts.confirmEmail({ email, code: "000000" }, browser());
    await accounts.sendCodeAgain(email, browser());
    const code = lastCode(email, "confirm-code");
    expect(await accounts.confirmEmail({ email, code }, browser())).toMatchObject(slowed);
  });

  it("entering a code: counts confirmation and reset codes together", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-02T15:00:00Z"));
    const email = await student();
    for (let tries = 0; tries < 9; tries += 1)
      await accounts.confirmEmail({ email, code: "000000" }, browser());
    const code = await resetCode(email);
    const input = { email, code, password: NEW_PASSWORD };
    expect(await accounts.resetPassword(input, browser())).toMatchObject(slowed);
    await loggedIn(email);
  });

  it("sending codes: an account after 5 in an hour, for reset and confirmation alike", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-02T16:00:00Z"));
    const email = await student();
    sent = [];
    for (let tries = 0; tries < 5; tries += 1)
      expect(await accounts.requestPasswordReset({ email }, browser())).toEqual({
        ok: true,
        email,
      });
    expect(await accounts.requestPasswordReset({ email }, browser())).toEqual({
      ...slowed,
      retryAfterSeconds: 3600,
    });
    expect(await accounts.sendCodeAgain(email, browser())).toMatchObject(slowed);
    expect(sent).toHaveLength(5);
  });

  it("sending codes: slows an address with no account the same way, so nothing is given away", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-02T17:00:00Z"));
    const email = newEmail();
    for (let tries = 0; tries < 5; tries += 1)
      await accounts.requestPasswordReset({ email }, browser());
    expect(await accounts.requestPasswordReset({ email }, browser())).toMatchObject(slowed);
  });

  it("sending codes: an address after 20 in an hour, whichever accounts", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-02T18:00:00Z"));
    const address = newAddress();
    for (let tries = 0; tries < 20; tries += 1)
      await accounts.requestPasswordReset({ email: newEmail() }, browser(address));
    const email = await student();
    sent = [];
    expect(await accounts.requestPasswordReset({ email }, browser(address))).toMatchObject(slowed);
    expect(sent).toEqual([]);
  });
});
