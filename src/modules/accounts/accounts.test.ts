import { eq } from "drizzle-orm";

import { createRateLimiter, memoryRateLimitStore } from "@/lib/rate-limit";
import { freshTestDatabase } from "@tests/support/database";
import { HOSTILE_STRINGS } from "@tests/support/hostile-input";
import { memoryLogger, type MemoryLogger } from "@tests/support/memory-logger";

import {
  createAccounts,
  mayStartTests,
  memoryCookieJar,
  type Accounts,
  type AccountMail,
  type CookieJar,
  type RequestContext,
} from "./index";
import { users, verifications } from "./tables";

const database = freshTestDatabase();
const CORRELATION_ID = "0b6f1f2e-3c4d-4e5f-8a9b-0c1d2e3f4a5b";
const PASSWORD = "correct-horse-1";
const THIRTY_DAYS_SECONDS = 30 * 24 * 60 * 60;
const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;

type Sent = { readonly to: string; readonly message: AccountMail; readonly correlationId: string };

let accounts: Accounts;
let sent: Sent[];
let memory: MemoryLogger;
let counter = 0;

beforeEach(() => {
  sent = [];
  memory = memoryLogger();
  accounts = createAccounts({
    db: database().db,
    secret: "solvix-test-session-secret-not-real-0001",
    appUrl: "http://localhost:3000",
    logger: memory.logger,
    limiter: createRateLimiter(memoryRateLimitStore()),
    sendMail: (to, message, correlationId) => {
      sent.push({ to, message, correlationId });
      return Promise.resolve();
    },
  });
});

afterEach(() => {
  vi.useRealTimers();
});

/** A fresh browser: its own cookies, and the request's headers. */
function browser(): RequestContext & { readonly cookies: CookieJar } {
  return { headers: new Headers(), cookies: memoryCookieJar(), correlationId: CORRELATION_ID };
}

function newEmail(): string {
  counter += 1;
  return `student${String(counter)}@example.com`;
}

function lastCode(to: string): string {
  const mail = sent.filter((item) => item.to === to).at(-1);
  if (mail?.message.template !== "confirm-code") throw new Error("no code was sent");
  return mail.message.data.code;
}

async function signedUp(email = newEmail()): Promise<{ email: string; code: string }> {
  const result = await accounts.signUp(
    { name: "Sita Gurung", email, password: PASSWORD },
    browser(),
  );
  expect(result.ok).toBe(true);
  return { email, code: lastCode(email) };
}

async function loggedIn(email: string): Promise<RequestContext> {
  const context = browser();
  expect(await accounts.logIn({ email, password: PASSWORD }, context)).toEqual({
    ok: true,
    role: "student",
  });
  return context;
}

describe("signing up (stories 1 and 5)", () => {
  it("makes a Student who is not confirmed yet and not logged in, and emails a 6-digit code", async () => {
    const email = newEmail();
    const context = browser();
    expect(
      await accounts.signUp(
        { name: "Sita Gurung", email: email.toUpperCase(), password: PASSWORD },
        context,
      ),
    ).toEqual({ ok: true, email });
    const code = lastCode(email);
    expect(code).toMatch(/^\d{6}$/);
    expect(sent).toEqual([
      {
        to: email,
        message: { template: "confirm-code", data: { code } },
        correlationId: CORRELATION_ID,
      },
    ]);
    expect(await accounts.currentUser(context)).toBeNull();
    const [stored] = await database().db.select().from(users).where(eq(users.email, email));
    expect(stored).toMatchObject({ name: "Sita Gurung", role: "student", emailVerified: false });
  });

  it("keeps the code hashed, never as typed", async () => {
    const { email, code } = await signedUp();
    const rows = await database().db.select().from(verifications);
    const mine = rows.filter((row) => row.identifier.endsWith(email));
    expect(mine).toHaveLength(1);
    expect(mine[0]?.value).not.toContain(code);
  });

  it("with an email already registered looks the same, and only the owner is told, by email", async () => {
    const { email } = await signedUp();
    sent = [];
    const again = await accounts.signUp(
      { name: "Someone Else", email: email.toUpperCase(), password: "another-password" },
      browser(),
    );
    expect(again).toEqual({ ok: true, email });
    expect(sent).toEqual([
      {
        to: email,
        message: { template: "already-registered", data: {} },
        correlationId: CORRELATION_ID,
      },
    ]);
    const rows = await database().db.select().from(users).where(eq(users.email, email));
    expect(rows).toHaveLength(1);
    expect(rows[0]?.name).toBe("Sita Gurung");
  });

  it.each([
    ["a role chosen by the browser", { role: "admin" }],
    ["a Partner Code", { partnerCode: "NEPAL1" }],
    ["a short password", { password: "short" }],
    ["a name with markup", { name: "<script>alert(1)</script>" }],
  ])("refuses %s, and makes no account", async (_case, change) => {
    const email = newEmail();
    const input = { name: "Sita Gurung", email, password: PASSWORD, ...change };
    expect(await accounts.signUp(input, browser())).toEqual({ ok: false, reason: "invalid" });
    expect(await database().db.select().from(users).where(eq(users.email, email))).toEqual([]);
    expect(sent).toEqual([]);
  });
});

describe("confirming the email with the code (story 5)", () => {
  it("confirms the email and logs the Student in", async () => {
    const { email, code } = await signedUp();
    const context = browser();
    expect(await accounts.confirmEmail({ email, code }, context)).toEqual({ ok: true });
    expect(await accounts.currentUser(context)).toMatchObject({
      email,
      name: "Sita Gurung",
      role: "student",
      confirmed: true,
    });
  });

  it("works once only", async () => {
    const { email, code } = await signedUp();
    await accounts.confirmEmail({ email, code }, browser());
    expect(await accounts.confirmEmail({ email, code }, browser())).toEqual({
      ok: false,
      reason: "wrong",
    });
  });

  it("refuses a wrong code, and stops taking tries after five", async () => {
    const { email, code } = await signedUp();
    const wrong = code === "000000" ? "111111" : "000000";
    for (let tries = 0; tries < 5; tries += 1) {
      expect(await accounts.confirmEmail({ email, code: wrong }, browser())).toEqual({
        ok: false,
        reason: "wrong",
      });
    }
    expect(await accounts.confirmEmail({ email, code }, browser())).toMatchObject({ ok: false });
  });

  it("is valid for 30 minutes", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const { email, code } = await signedUp();
    vi.setSystemTime(Date.now() + 31 * MINUTE_MS);
    expect(await accounts.confirmEmail({ email, code }, browser())).toEqual({
      ok: false,
      reason: "expired",
    });
  });

  it("is still valid at 29 minutes", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const { email, code } = await signedUp();
    vi.setSystemTime(Date.now() + 29 * MINUTE_MS);
    expect(await accounts.confirmEmail({ email, code }, browser())).toEqual({ ok: true });
  });

  it("can be sent again: the new code works and the old one does not", async () => {
    const { email, code: first } = await signedUp();
    await accounts.sendCodeAgain(email, browser());
    const second = lastCode(email);
    expect(sent.filter((item) => item.to === email)).toHaveLength(2);
    if (first !== second) {
      expect(await accounts.confirmEmail({ email, code: first }, browser())).toMatchObject({
        ok: false,
      });
    }
    expect(await accounts.confirmEmail({ email, code: second }, browser())).toEqual({ ok: true });
  });

  it("is never sent again to an address with no account, or one already confirmed", async () => {
    const { email, code } = await signedUp();
    await accounts.confirmEmail({ email, code }, browser());
    sent = [];
    await accounts.sendCodeAgain(email, browser());
    await accounts.sendCodeAgain(newEmail(), browser());
    expect(sent).toEqual([]);
  });

  it("refuses a code for an address with no account, as it refuses a wrong one", async () => {
    expect(await accounts.confirmEmail({ email: newEmail(), code: "123456" }, browser())).toEqual({
      ok: false,
      reason: "wrong",
    });
  });
});

describe("logging in and out (stories 9 to 11)", () => {
  it("logs in with the email and password, with a secure, HTTP-only cookie for 30 days", async () => {
    const { email } = await signedUp();
    const context = await loggedIn(email.toUpperCase().toLowerCase());
    const cookie = context.cookies.all().find((item) => item.name.endsWith("session_token"));
    expect(cookie?.options).toMatchObject({
      httpOnly: true,
      secure: true,
      sameSite: "lax",
      path: "/",
      maxAge: THIRTY_DAYS_SECONDS,
    });
  });

  it("lets a Student who has not confirmed yet look around (story 6)", async () => {
    const { email } = await signedUp();
    const user = await accounts.currentUser(await loggedIn(email));
    expect(user).toMatchObject({ email, confirmed: false, role: "student" });
  });

  it.each([
    ["a wrong password", "wrong-password-1"],
    ["an address with no account", PASSWORD],
  ])("refuses %s with the same answer", async (_case, password) => {
    const { email } = await signedUp();
    const target = password === PASSWORD ? newEmail() : email;
    const context = browser();
    expect(await accounts.logIn({ email: target, password }, context)).toEqual({
      ok: false,
      reason: "no-match",
    });
    expect(await accounts.currentUser(context)).toBeNull();
  });

  it("stays logged in for 30 days, and no longer", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const { email } = await signedUp();
    const context = await loggedIn(email);
    vi.setSystemTime(Date.now() + 29 * DAY_MS);
    expect(await accounts.currentUser(context)).not.toBeNull();
    vi.setSystemTime(Date.now() + 2 * DAY_MS);
    expect(await accounts.currentUser(context)).toBeNull();
  });

  it("logs out: the session ends on the server, so its old cookie no longer works", async () => {
    const { email } = await signedUp();
    const context = await loggedIn(email);
    const copied = memoryCookieJar(context.cookies.all());
    await accounts.logOut(context);
    expect(await accounts.currentUser(context)).toBeNull();
    expect(await accounts.currentUser({ ...context, cookies: copied })).toBeNull();
  });

  it("treats a changed cookie as no login", async () => {
    const { email } = await signedUp();
    const context = await loggedIn(email);
    const forged = memoryCookieJar(
      context.cookies.all().map((item) => ({ ...item, value: `${item.value.slice(0, -2)}xx` })),
    );
    expect(await accounts.currentUser({ ...context, cookies: forged })).toBeNull();
  });

  it("treats a switched-off account as logged out", async () => {
    const { email } = await signedUp();
    const context = await loggedIn(email);
    await database().db.update(users).set({ active: false }).where(eq(users.email, email));
    expect(await accounts.currentUser(context)).toBeNull();
    expect(await accounts.logIn({ email, password: PASSWORD }, browser())).toEqual({
      ok: false,
      reason: "no-match",
    });
  });

  it.each(HOSTILE_STRINGS)("refuses %s as an email, without repeating it", async (email) => {
    const result = await accounts.logIn({ email, password: email }, browser());
    expect(result).toEqual({ ok: false, reason: "no-match" });
    expect(memory.text()).not.toContain(email);
  });
});

describe("what is logged", () => {
  it("carries the request's correlation id on the login library's own lines", async () => {
    const { email } = await signedUp();
    await accounts.logIn({ email, password: "wrong-password-1" }, browser());
    const library = memory
      .lines()
      .filter((line) => String(line["message"]).startsWith("login library"));
    expect(library.length).toBeGreaterThan(0);
    expect(library.every((line) => line["correlation_id"] === CORRELATION_ID)).toBe(true);
  });

  it("never a password, a code, a name or an email", async () => {
    const { email, code } = await signedUp();
    await accounts.logIn({ email, password: "wrong-password-1" }, browser());
    await accounts.confirmEmail({ email, code: "999999" }, browser());
    await accounts.confirmEmail({ email, code }, browser());
    for (const secret of [PASSWORD, "wrong-password-1", code, email, "Sita Gurung"]) {
      expect(memory.text()).not.toContain(secret);
    }
  });
});

describe("starting a test (story 6: the check Attempts will call)", () => {
  it("is allowed once the email is confirmed", () => {
    expect(mayStartTests({ confirmed: true, role: "student" })).toEqual({ ok: true });
  });

  it("asks a Student who has not confirmed to confirm first", () => {
    expect(mayStartTests({ confirmed: false, role: "student" })).toEqual({
      ok: false,
      reason: "confirm-email",
    });
  });
});
