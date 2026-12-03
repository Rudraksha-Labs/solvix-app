import { eq } from "drizzle-orm";

import { adminActionsAbout } from "@/lib/admin-actions";
import { createRateLimiter, memoryRateLimitStore } from "@/lib/rate-limit";
import { freshTestDatabase } from "@tests/support/database";
import { HOSTILE_STRINGS } from "@tests/support/hostile-input";
import { memoryLogger, type MemoryLogger } from "@tests/support/memory-logger";

import {
  createAccounts,
  createFirstAdmin,
  INVITE_SECONDS,
  mayStartTests,
  memoryCookieJar,
  type Accounts,
  type AccountMail,
  type AccountUser,
  type RequestContext,
} from "./index";
import { adminInvites, sessions, users } from "./tables";

const database = freshTestDatabase();
const CORRELATION_ID = "1c6f1f2e-3c4d-4e5f-8a9b-0c1d2e3f4a5b";
const PASSWORD = "admin-password-1";
const HOUR_MS = 60 * 60 * 1000;

type Sent = { readonly to: string; readonly message: AccountMail };

let accounts: Accounts;
let sent: Sent[];
let memory: MemoryLogger;
let counter = 0;

beforeEach(() => {
  sent = [];
  memory = memoryLogger();
  accounts = createAccounts({
    db: database().db,
    secret: "solvix-test-session-secret-not-real-0002",
    appUrl: "http://localhost:3000",
    logger: memory.logger,
    limiter: createRateLimiter(memoryRateLimitStore()),
    sendMail: (to, message) => {
      sent.push({ to, message });
      return Promise.resolve();
    },
  });
});

afterEach(() => {
  vi.useRealTimers();
});

function browser(): RequestContext {
  return { headers: new Headers(), cookies: memoryCookieJar(), correlationId: CORRELATION_ID };
}

function newEmail(kind = "admin"): string {
  counter += 1;
  return `${kind}${String(counter)}@example.com`;
}

async function userByEmail(email: string): Promise<AccountUser> {
  const [row] = await database().db.select().from(users).where(eq(users.email, email));
  if (row === undefined) throw new Error("no such user");
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    confirmed: row.emailVerified,
  };
}

/** An Admin made the way a deploy makes the first one. */
async function anAdmin(name = "Asha Admin"): Promise<AccountUser> {
  const email = newEmail();
  const outcome = await createFirstAdmin(
    { db: database().db, logger: memory.logger },
    { name, email, password: PASSWORD },
  );
  expect(outcome).toBe("created");
  return userByEmail(email);
}

async function aStudent(): Promise<AccountUser> {
  const email = newEmail("student");
  await accounts.signUp({ name: "Sita Gurung", email, password: PASSWORD }, browser());
  return userByEmail(email);
}

function inviteCode(to: string): string {
  const mail = sent.filter((item) => item.to === to).at(-1);
  if (mail?.message.template !== "admin-invite") throw new Error("no invite was sent");
  return mail.message.data.code;
}

async function invited(by: AccountUser, email = newEmail()): Promise<string> {
  const result = await accounts.inviteAdmin(by, { email }, browser());
  expect(result).toEqual({ ok: true, email });
  return email;
}

async function inviteIdOf(email: string): Promise<string> {
  const [row] = await database()
    .db.select({ id: adminInvites.id })
    .from(adminInvites)
    .where(eq(adminInvites.email, email));
  if (row === undefined) throw new Error("no invite");
  return row.id;
}

async function joined(by: AccountUser, name = "Bikash Admin"): Promise<AccountUser> {
  const email = await invited(by);
  const context = browser();
  const result = await accounts.joinAsAdmin(
    { email, code: inviteCode(email), name, password: PASSWORD },
    context,
  );
  expect(result).toEqual({ ok: true });
  return userByEmail(email);
}

function joinWith(
  email: string,
  code: string,
  context = browser(),
): ReturnType<Accounts["joinAsAdmin"]> {
  return accounts.joinAsAdmin({ email, code, name: "Bikash Admin", password: PASSWORD }, context);
}

async function invitesFor(email: string): Promise<number> {
  const rows = await database().db.select().from(adminInvites).where(eq(adminInvites.email, email));
  return rows.length;
}

async function isActive(id: string): Promise<boolean> {
  const [row] = await database().db.select().from(users).where(eq(users.id, id));
  return row?.active === true;
}

async function stateOf(actor: AccountUser, email: string): Promise<string | undefined> {
  const listed = await accounts.listAdmins(actor);
  if (!listed.ok) throw new Error("not listed");
  return listed.admins.find((admin) => admin.email === email)?.state;
}

describe("the first Admin, made by the migrate step (story 173)", () => {
  const deps = (): Parameters<typeof createFirstAdmin>[0] => ({
    db: database().db,
    logger: memory.logger,
  });

  it("is created from the three deploy values, confirmed and able to log in", async () => {
    const email = newEmail();
    const outcome = await createFirstAdmin(deps(), {
      name: "Asha Admin",
      email: email.toUpperCase(),
      password: PASSWORD,
    });
    expect(outcome).toBe("created");
    const admin = await userByEmail(email);
    expect(admin).toMatchObject({ role: "admin", confirmed: true, name: "Asha Admin" });
    const context = browser();
    expect(await accounts.logIn({ email, password: PASSWORD }, context)).toEqual({
      ok: true,
      role: "admin",
    });
    expect(await accounts.currentUser(context)).toMatchObject({ role: "admin", email });
    const record = await adminActionsAbout(database().db, "admin", admin.id);
    expect(record.map((line) => line.what)).toEqual(["created on deploy"]);
  });

  it("never changes an Admin who already has that email", async () => {
    const admin = await anAdmin("First Name");
    const outcome = await createFirstAdmin(deps(), {
      name: "Changed Name",
      email: admin.email,
      password: "another-password-2",
    });
    expect(outcome).toBe("exists");
    expect((await userByEmail(admin.email)).name).toBe("First Name");
    expect(await accounts.logIn({ email: admin.email, password: PASSWORD }, browser())).toEqual({
      ok: true,
      role: "admin",
    });
  });

  it("never turns a Student with that email into an Admin", async () => {
    const student = await aStudent();
    const outcome = await createFirstAdmin(deps(), {
      name: "Asha Admin",
      email: student.email,
      password: PASSWORD,
    });
    expect(outcome).toBe("exists");
    expect((await userByEmail(student.email)).role).toBe("student");
  });

  it("is skipped when no values are given, and refused when they are not right", async () => {
    expect(await createFirstAdmin(deps(), {})).toBe("skipped");
    expect(
      await createFirstAdmin(deps(), { name: "A", email: "not-an-email", password: PASSWORD }),
    ).toBe("invalid");
    expect(
      await createFirstAdmin(deps(), { name: "A", email: newEmail(), password: "short" }),
    ).toBe("invalid");
    expect(memory.text()).not.toContain(PASSWORD);
  });
});

describe("an Admin's account (stories 174 and 179)", () => {
  it("logs in on the same page as a Student and is told it is an Admin", async () => {
    const admin = await anAdmin();
    const result = await accounts.logIn({ email: admin.email, password: PASSWORD }, browser());
    expect(result).toEqual({ ok: true, role: "admin" });
  });

  it("can never start a test", async () => {
    const admin = await anAdmin();
    expect(mayStartTests(admin)).toEqual({ ok: false, reason: "admin" });
  });

  it("is never made by signing up, even when the browser asks for it", async () => {
    const email = newEmail();
    await accounts.signUp({ name: "Sita", email, password: PASSWORD, role: "admin" }, browser());
    await accounts.signUp({ name: "Sita", email, password: PASSWORD }, browser());
    expect((await userByEmail(email)).role).toBe("student");
  });
});

describe("inviting an Admin (story 176)", () => {
  it("emails a one-time 6-digit code and lists the person as Invited", async () => {
    const admin = await anAdmin();
    const email = await invited(admin, newEmail().toUpperCase().toLowerCase());
    expect(inviteCode(email)).toMatch(/^\d{6}$/);
    expect(await stateOf(admin, email)).toBe("invited");
    const [row] = await database()
      .db.select()
      .from(adminInvites)
      .where(eq(adminInvites.email, email));
    expect(row?.codeHash).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(row)).not.toContain(inviteCode(email));
    const record = await adminActionsAbout(database().db, "invite", await inviteIdOf(email));
    expect(record).toMatchObject([{ adminId: admin.id, what: "invited an Admin" }]);
  });

  it("lets the invited person choose their own name and password, then logs them in", async () => {
    const admin = await anAdmin();
    const email = await invited(admin);
    const context = browser();
    expect(await joinWith(email, inviteCode(email), context)).toEqual({ ok: true });
    expect(await accounts.currentUser(context)).toMatchObject({
      email,
      role: "admin",
      name: "Bikash Admin",
      confirmed: true,
    });
    expect(await stateOf(admin, email)).toBe("active");
    expect(await invitesFor(email)).toBe(0);
    const joinedAdmin = await userByEmail(email);
    expect(await adminActionsAbout(database().db, "admin", joinedAdmin.id)).toMatchObject([
      { adminId: joinedAdmin.id, what: "joined as an Admin" },
    ]);
  });

  it("refuses an email that already belongs to an Admin, a Student or an invite", async () => {
    const admin = await anAdmin();
    const student = await aStudent();
    const email = await invited(admin);
    for (const taken of [admin.email, student.email, email]) {
      expect(await accounts.inviteAdmin(admin, { email: taken }, browser())).toEqual({
        ok: false,
        reason: "taken",
      });
    }
  });

  it("refuses a wrong code, stops after five wrong tries, and refuses an old code", async () => {
    const admin = await anAdmin();
    const email = await invited(admin);
    const code = inviteCode(email);
    const wrong = code === "000000" ? "111111" : "000000";
    for (let tries = 1; tries < 5; tries += 1)
      expect(await joinWith(email, wrong)).toEqual({ ok: false, reason: "wrong" });
    expect(await joinWith(email, wrong)).toEqual({ ok: false, reason: "too-many" });
    expect(await joinWith(email, code)).toEqual({ ok: false, reason: "too-many" });
  });

  it("refuses a code after 48 hours", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const admin = await anAdmin();
    const email = await invited(admin);
    expect(INVITE_SECONDS).toBe(48 * 60 * 60);
    vi.setSystemTime(Date.now() + 48 * HOUR_MS + 1000);
    const result = await accounts.joinAsAdmin(
      { email, code: inviteCode(email), name: "B", password: PASSWORD },
      browser(),
    );
    expect(result).toEqual({ ok: false, reason: "expired" });
  });

  it("answers wrong for an email with no invite", async () => {
    const result = await accounts.joinAsAdmin(
      { email: newEmail(), code: "123456", name: "B", password: PASSWORD },
      browser(),
    );
    expect(result).toEqual({ ok: false, reason: "wrong" });
  });

  it("sends a new code again, after which the old one no longer works", async () => {
    const admin = await anAdmin();
    const email = await invited(admin);
    const oldCode = inviteCode(email);
    const inviteId = await inviteIdOf(email);
    expect(await accounts.sendInviteAgain(admin, { inviteId }, browser())).toEqual({
      ok: true,
      email,
    });
    const newCode = inviteCode(email);
    if (oldCode !== newCode)
      expect(await joinWith(email, oldCode)).toEqual({ ok: false, reason: "wrong" });
    expect(await joinWith(email, newCode)).toEqual({ ok: true });
    expect(
      (await adminActionsAbout(database().db, "invite", inviteId)).map((line) => line.what),
    ).toEqual(["invited an Admin", "sent the code again"]);
  });

  it("cancels an invite, after which its code no longer works", async () => {
    const admin = await anAdmin();
    const email = await invited(admin);
    const inviteId = await inviteIdOf(email);
    expect(await accounts.cancelInvite(admin, { inviteId }, browser())).toEqual({
      ok: true,
      email,
    });
    expect(await stateOf(admin, email)).toBeUndefined();
    const result = await accounts.joinAsAdmin(
      { email, code: inviteCode(email), name: "B", password: PASSWORD },
      browser(),
    );
    expect(result).toEqual({ ok: false, reason: "wrong" });
    const record = await adminActionsAbout(database().db, "invite", inviteId);
    expect(record.map((line) => line.what)).toEqual(["invited an Admin", "cancelled the invite"]);
  });

  it("refuses bad, unknown and hostile input, storing nothing", async () => {
    const admin = await anAdmin();
    const before = await database().db.select().from(adminInvites);
    const bad: unknown[] = [
      {},
      { email: 42 },
      { email: `${"a".repeat(250)}@example.com` },
      { email: newEmail(), role: "admin" },
      ...HOSTILE_STRINGS.map((email) => ({ email })),
    ];
    for (const input of bad)
      expect(await accounts.inviteAdmin(admin, input, browser())).toEqual({
        ok: false,
        reason: "invalid",
      });
    for (const input of [{}, { inviteId: "not-a-uuid" }, { inviteId: admin.id, extra: 1 }])
      expect(await accounts.cancelInvite(admin, input, browser())).toEqual({
        ok: false,
        reason: "not-found",
      });
    expect(await database().db.select().from(adminInvites)).toEqual(before);
  });

  it("refuses a join with hostile or missing fields", async () => {
    const admin = await anAdmin();
    const email = await invited(admin);
    const code = inviteCode(email);
    for (const name of HOSTILE_STRINGS.filter((text) => /[<>]/.test(text)))
      expect(
        await accounts.joinAsAdmin({ email, code, name, password: PASSWORD }, browser()),
      ).toEqual({ ok: false, reason: "invalid" });
    expect(await accounts.joinAsAdmin({ email, code }, browser())).toEqual({
      ok: false,
      reason: "invalid",
    });
    expect(memory.text()).not.toContain(code);
    expect(memory.text()).not.toContain(email);
  });
});

describe("deactivating an Admin (story 177)", () => {
  it("ends their sessions, stops them logging in, and lists them as Deactivated", async () => {
    const admin = await anAdmin();
    const other = await joined(admin);
    const theirs = browser();
    await accounts.logIn({ email: other.email, password: PASSWORD }, theirs);
    expect(await accounts.deactivateAdmin(admin, { adminId: other.id }, browser())).toEqual({
      ok: true,
      name: other.name,
    });
    expect(await accounts.currentUser(theirs)).toBeNull();
    const left = await database().db.select().from(sessions).where(eq(sessions.userId, other.id));
    expect(left).toHaveLength(0);
    expect(await accounts.logIn({ email: other.email, password: PASSWORD }, browser())).toEqual({
      ok: false,
      reason: "no-match",
    });
    expect(await stateOf(admin, other.email)).toBe("deactivated");
    expect((await adminActionsAbout(database().db, "admin", other.id)).at(-1)).toMatchObject({
      adminId: admin.id,
      what: "deactivated",
    });
  });

  it("is never allowed for yourself, and the list says why", async () => {
    const admin = await anAdmin();
    await joined(admin);
    expect(await accounts.deactivateAdmin(admin, { adminId: admin.id }, browser())).toEqual({
      ok: false,
      reason: "yourself",
    });
    const listed = await accounts.listAdmins(admin);
    if (!listed.ok) throw new Error("not listed");
    expect(listed.admins.find((row) => row.you)).toMatchObject({ deactivateBlocked: "yourself" });
  });

  it("never leaves no active Admin, even when two deactivate each other at once", async () => {
    const admin = await anAdmin();
    const other = await joined(admin);
    const results = await Promise.all([
      accounts.deactivateAdmin(admin, { adminId: other.id }, browser()),
      accounts.deactivateAdmin(other, { adminId: admin.id }, browser()),
    ]);
    expect(results.filter((result) => result.ok)).toHaveLength(1);
    expect([await isActive(admin.id), await isActive(other.id)].filter(Boolean)).toHaveLength(1);
  });

  it("reactivates a deactivated Admin, who can log in again", async () => {
    const admin = await anAdmin();
    const other = await joined(admin);
    await accounts.deactivateAdmin(admin, { adminId: other.id }, browser());
    expect(await accounts.reactivateAdmin(admin, { adminId: other.id }, browser())).toEqual({
      ok: true,
      name: other.name,
    });
    expect(await accounts.logIn({ email: other.email, password: PASSWORD }, browser())).toEqual({
      ok: true,
      role: "admin",
    });
    const record = await adminActionsAbout(database().db, "admin", other.id);
    expect(record.at(-1)).toMatchObject({ what: "reactivated" });
  });

  it("never deactivates a Student through the Admins page", async () => {
    const admin = await anAdmin();
    const student = await aStudent();
    expect(await accounts.deactivateAdmin(admin, { adminId: student.id }, browser())).toEqual({
      ok: false,
      reason: "not-found",
    });
  });
});

describe("only an Admin may manage Admins (story 178)", () => {
  it("answers not found to a Student for every call", async () => {
    const admin = await anAdmin();
    const student = await aStudent();
    const email = await invited(admin);
    const inviteId = await inviteIdOf(email);
    const notFound = { ok: false, reason: "not-found" };
    expect(await accounts.listAdmins(student)).toEqual(notFound);
    expect(await accounts.inviteAdmin(student, { email: newEmail() }, browser())).toEqual(notFound);
    expect(await accounts.sendInviteAgain(student, { inviteId }, browser())).toEqual(notFound);
    expect(await accounts.cancelInvite(student, { inviteId }, browser())).toEqual(notFound);
    expect(await accounts.deactivateAdmin(student, { adminId: admin.id }, browser())).toEqual(
      notFound,
    );
    expect(await accounts.reactivateAdmin(student, { adminId: admin.id }, browser())).toEqual(
      notFound,
    );
    expect(await stateOf(admin, email)).toBe("invited");
    expect(await stateOf(admin, admin.email)).toBe("active");
  });
});
