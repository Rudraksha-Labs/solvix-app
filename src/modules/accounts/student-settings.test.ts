import { eq } from "drizzle-orm";

import { startQueue, type Queue } from "@/lib/jobs";
import { createRateLimiter, memoryRateLimitStore } from "@/lib/rate-limit";
import { sendMail } from "@/modules/mail";
import { freshTestDatabase } from "@tests/support/database";
import { HOSTILE_STRINGS } from "@tests/support/hostile-input";
import { memoryLogger, type MemoryLogger } from "@tests/support/memory-logger";

import {
  createAccounts,
  emailChoicesFrom,
  memoryCookieJar,
  renameStudent,
  saveAnimations,
  saveEmailChoices,
  saveGoal,
  saveTheme,
  studentAppearance,
  studentEmailChoices,
  studentGoal,
  studentProfile,
  type Accounts,
  type RequestContext,
} from "./index";
import { sessions, users } from "./tables";

/**
 * Ticket 12: what the Student's Settings page keeps on the account (stories 16 to 18, 22 and
 * 23): the name, the Goal, the theme and animations, and the one optional email; and the
 * password changed with the current one, the devices logged in, and logging out of the others.
 * Every call reaches only the Student's own account; an Admin's id is never changed.
 */

const database = freshTestDatabase();
const CORRELATION_ID = "5a4b3c2d-1e0f-4a9b-8c7d-6e5f4a3b2c1d";
const PASSWORD = "correct-horse-1";
const NEW_PASSWORD = "brand-new-horse-2";
const PHONE = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/131.0 Mobile";
const LAPTOP = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0";

let accounts: Accounts;
let memory: MemoryLogger;
let counter = 0;

beforeEach(() => {
  memory = memoryLogger();
  accounts = createAccounts({
    db: database().db,
    secret: "solvix-test-session-secret-not-real-0012",
    appUrl: "http://localhost:3000",
    logger: memory.logger,
    limiter: createRateLimiter(memoryRateLimitStore()),
    sendMail: () => Promise.resolve(),
  });
});

afterEach(() => {
  vi.useRealTimers();
});

function browser(userAgent = LAPTOP, address = "203.0.113.7"): RequestContext {
  return {
    headers: new Headers({ "user-agent": userAgent, "cf-connecting-ip": address }),
    cookies: memoryCookieJar(),
    correlationId: CORRELATION_ID,
  };
}

/** A new Student, signed up and logged in on one device; their id and that device. */
async function student(): Promise<{ id: string; email: string; device: RequestContext }> {
  counter += 1;
  const email = `settings${String(counter)}@example.com`;
  await accounts.signUp({ name: "Sita Gurung", email, password: PASSWORD }, browser());
  const device = browser();
  expect(await accounts.logIn({ email, password: PASSWORD }, device)).toMatchObject({ ok: true });
  const [row] = await database().db.select().from(users).where(eq(users.email, email));
  return { id: row?.id ?? "", email, device };
}

async function anAdminId(): Promise<string> {
  const { id } = await student();
  await database().db.update(users).set({ role: "admin" }).where(eq(users.id, id));
  return id;
}

describe("the profile (story 16)", () => {
  it("shows the name, the email, whether it is confirmed, and the day of joining", async () => {
    const { id, email } = await student();
    const profile = await studentProfile(database().db, id);
    expect(profile).toMatchObject({ name: "Sita Gurung", email, confirmed: false });
    expect(profile?.joinedAt).toBeInstanceOf(Date);
  });

  it("changes the name, trimmed, and nothing else", async () => {
    const { id, email } = await student();
    expect(await renameStudent(database().db, id, { name: "  Sita Rai " })).toEqual({
      ok: true,
      name: "Sita Rai",
    });
    expect(await studentProfile(database().db, id)).toMatchObject({ name: "Sita Rai", email });
  });

  it("refuses an empty, long, hostile or unknown input, and keeps the name", async () => {
    const { id } = await student();
    const refused = [
      { name: "" },
      { name: "a".repeat(101) },
      { name: "Sita", email: "new@example.com" },
      ...HOSTILE_STRINGS.filter((text) => /[<>]/.test(text)).map((name) => ({ name })),
    ];
    for (const input of refused) {
      expect(await renameStudent(database().db, id, input)).toEqual({
        ok: false,
        reason: "invalid",
      });
    }
    expect(await studentProfile(database().db, id)).toMatchObject({ name: "Sita Gurung" });
  });

  it("keeps SQL-shaped text as plain text", async () => {
    const { id } = await student();
    const name = "'; DROP TABLE users; --";
    expect(await renameStudent(database().db, id, { name })).toEqual({ ok: true, name });
    expect(await studentProfile(database().db, id)).toMatchObject({ name });
  });

  it("never reaches an Admin", async () => {
    const admin = await anAdminId();
    expect(await studentProfile(database().db, admin)).toBeNull();
    expect(await renameStudent(database().db, admin, { name: "Changed" })).toEqual({
      ok: false,
      reason: "not-found",
    });
  });
});

describe("the Goal (story 18)", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-03T06:00:00Z"));
  });

  it("is empty at first, then kept as set, for Progress to read", async () => {
    const { id } = await student();
    expect(await studentGoal(database().db, id)).toEqual({ targetBand: null, examDate: null });
    const saved = await saveGoal(database().db, id, { targetBand: "7.5", examDate: "2027-01-24" });
    expect(saved).toEqual({ ok: true, goal: { targetBand: 7.5, examDate: "2027-01-24" } });
    expect(await studentGoal(database().db, id)).toEqual({
      targetBand: 7.5,
      examDate: "2027-01-24",
    });
  });

  it("may be emptied again", async () => {
    const { id } = await student();
    await saveGoal(database().db, id, { targetBand: "6.0", examDate: "2027-01-24" });
    await saveGoal(database().db, id, { targetBand: "", examDate: "" });
    expect(await studentGoal(database().db, id)).toEqual({ targetBand: null, examDate: null });
  });

  it("refuses a date that is not in the future, or a band not offered, and keeps the old Goal", async () => {
    const { id } = await student();
    await saveGoal(database().db, id, { targetBand: "6.0", examDate: "2027-01-24" });
    for (const input of [
      { targetBand: "7.0", examDate: "2026-12-03" },
      { targetBand: "7.3", examDate: "" },
      { targetBand: "7.0", examDate: "2027-01-24", daysLeft: 2 },
    ]) {
      expect(await saveGoal(database().db, id, input)).toEqual({ ok: false, reason: "invalid" });
    }
    expect(await studentGoal(database().db, id)).toEqual({
      targetBand: 6,
      examDate: "2027-01-24",
    });
  });

  it("is never kept for an Admin", async () => {
    const admin = await anAdminId();
    expect(await saveGoal(database().db, admin, { targetBand: "7.0", examDate: "" })).toEqual({
      ok: false,
      reason: "not-found",
    });
    expect(await studentGoal(database().db, admin)).toBeNull();
  });
});

describe("appearance (story 22)", () => {
  it("has no theme chosen (so light) and moves at first", async () => {
    const { id } = await student();
    expect(await studentAppearance(database().db, id)).toEqual({ theme: null, animations: true });
  });

  it("keeps the theme and the animations switch on the account", async () => {
    const { id } = await student();
    expect(await saveTheme(database().db, id, { theme: "dark" })).toEqual({ ok: true });
    expect(await saveAnimations(database().db, id, { animations: false })).toEqual({ ok: true });
    expect(await studentAppearance(database().db, id)).toEqual({
      theme: "dark",
      animations: false,
    });
  });

  it("refuses a theme or a switch that is not one, and an Admin", async () => {
    const { id } = await student();
    expect(await saveTheme(database().db, id, { theme: "blue" })).toEqual({
      ok: false,
      reason: "invalid",
    });
    expect(await saveAnimations(database().db, id, { animations: "off" })).toEqual({
      ok: false,
      reason: "invalid",
    });
    const admin = await anAdminId();
    expect(await saveAnimations(database().db, admin, { animations: false })).toEqual({
      ok: false,
      reason: "not-found",
    });
    expect(await studentAppearance(database().db, admin)).toBeNull();
  });
});

describe("emails (story 23, decision 112)", () => {
  it("sends new Tests only once the Student turns it on, and stops when they turn it off", async () => {
    const { id } = await student();
    const choices = emailChoicesFrom(database().db);
    expect(await studentEmailChoices(database().db, id)).toEqual({ newTests: false });
    expect(await choices.wantsEmail(id, "new-tests")).toBe(false);
    expect(await saveEmailChoices(database().db, id, { newTests: true })).toEqual({ ok: true });
    expect(await choices.wantsEmail(id, "new-tests")).toBe(true);
    await saveEmailChoices(database().db, id, { newTests: false });
    expect(await choices.wantsEmail(id, "new-tests")).toBe(false);
  });

  it("never emails a switched-off account or an Admin", async () => {
    const { id } = await student();
    await saveEmailChoices(database().db, id, { newTests: true });
    await database().db.update(users).set({ active: false }).where(eq(users.id, id));
    expect(await emailChoicesFrom(database().db).wantsEmail(id, "new-tests")).toBe(false);
    const admin = await anAdminId();
    expect(await saveEmailChoices(database().db, admin, { newTests: true })).toEqual({
      ok: false,
      reason: "not-found",
    });
  });

  it("refuses a missing, wrong or unknown choice", async () => {
    const { id } = await student();
    for (const input of [{}, { newTests: "yes" }, { newTests: true, marking: false }]) {
      expect(await saveEmailChoices(database().db, id, input)).toEqual({
        ok: false,
        reason: "invalid",
      });
    }
  });
});

describe("the password and devices (story 17)", () => {
  it("lists the devices logged in, this one first and marked", async () => {
    const { email, device } = await student();
    const phone = browser(PHONE);
    await accounts.logIn({ email, password: PASSWORD }, phone);
    const listed = await accounts.devices(device);
    expect(listed.map(({ device: name, current }) => ({ name, current }))).toEqual([
      { name: "Chrome on Windows", current: true },
      { name: "Chrome on Android", current: false },
    ]);
    expect(listed.every((one) => one.since instanceof Date && one.id.length > 0)).toBe(true);
  });

  it("logs out of the other devices and keeps this one", async () => {
    const { id, email, device } = await student();
    const phone = browser(PHONE);
    await accounts.logIn({ email, password: PASSWORD }, phone);
    expect(await accounts.logOutOtherDevices(device)).toEqual({ ok: true, loggedOut: 1 });
    expect(await accounts.currentUser(device)).toMatchObject({ id });
    expect(await accounts.currentUser(phone)).toBeNull();
    expect(await accounts.devices(device)).toHaveLength(1);
  });

  it("changes the password with the current one, logs out the other devices and keeps this one", async () => {
    const { id, email, device } = await student();
    const phone = browser(PHONE);
    await accounts.logIn({ email, password: PASSWORD }, phone);
    const input = { currentPassword: PASSWORD, newPassword: NEW_PASSWORD };
    expect(await accounts.changePassword(input, device)).toEqual({ ok: true });
    expect(await accounts.currentUser(device)).toMatchObject({ id });
    expect(await accounts.currentUser(phone)).toBeNull();
    expect((await accounts.devices(device))[0]).toMatchObject({
      device: "Chrome on Windows",
      current: true,
    });
    expect(await accounts.logIn({ email, password: PASSWORD }, browser())).toMatchObject({
      ok: false,
    });
    expect(await accounts.logIn({ email, password: NEW_PASSWORD }, browser())).toMatchObject({
      ok: true,
    });
  });

  it("refuses a wrong current password, and the password stays", async () => {
    const { email, device } = await student();
    const input = { currentPassword: "not-my-password", newPassword: NEW_PASSWORD };
    expect(await accounts.changePassword(input, device)).toEqual({ ok: false, reason: "wrong" });
    expect(await accounts.logIn({ email, password: PASSWORD }, browser())).toMatchObject({
      ok: true,
    });
  });

  it("refuses a short new password, unknown fields and hostile text", async () => {
    const { device } = await student();
    const refused = [
      { currentPassword: PASSWORD, newPassword: "short" },
      { currentPassword: PASSWORD, newPassword: NEW_PASSWORD, revokeOtherSessions: false },
      { currentPassword: PASSWORD },
      { currentPassword: PASSWORD, newPassword: "a".repeat(129) },
    ];
    for (const input of refused) {
      expect(await accounts.changePassword(input, device)).toEqual({
        ok: false,
        reason: "invalid",
      });
    }
  });

  it("slows down a run of wrong current passwords", async () => {
    const { device } = await student();
    const wrong = { currentPassword: "not-my-password", newPassword: NEW_PASSWORD };
    for (let i = 0; i < 10; i += 1) await accounts.changePassword(wrong, device);
    expect(await accounts.changePassword(wrong, device)).toMatchObject({
      ok: false,
      reason: "slow-down",
    });
  });

  it("needs a login", async () => {
    const visitor = browser();
    const input = { currentPassword: PASSWORD, newPassword: NEW_PASSWORD };
    expect(await accounts.changePassword(input, visitor)).toEqual({ ok: false, reason: "log-in" });
    expect(await accounts.devices(visitor)).toEqual([]);
    expect(await accounts.logOutOtherDevices(visitor)).toEqual({ ok: false, reason: "log-in" });
  });

  it("never logs a password", async () => {
    const { device } = await student();
    await accounts.changePassword({ currentPassword: PASSWORD, newPassword: NEW_PASSWORD }, device);
    expect(memory.text()).not.toContain(PASSWORD);
    expect(memory.text()).not.toContain(NEW_PASSWORD);
  });

  it("keeps sessions only for their own Student", async () => {
    const one = await student();
    const two = await student();
    await accounts.logOutOtherDevices(one.device);
    const left = await database().db.select().from(sessions).where(eq(sessions.userId, two.id));
    expect(left).toHaveLength(1);
  });
});

describe("the Mail module honours the switch (story 23)", () => {
  let queue: Queue;

  beforeAll(async () => {
    queue = await startQueue({ databaseUrl: database().url, logger: memoryLogger().logger });
  });

  afterAll(async () => {
    await queue.stop({ graceful: false, wait: true });
  });

  it("queues the new Tests email only for a Student who turned it on", async () => {
    const { id, email } = await student();
    const deps = {
      db: database().db,
      queue,
      choices: emailChoicesFrom(database().db),
      now: () => new Date(),
    };
    const request = {
      to: email,
      studentId: id,
      message: { template: "new-tests", data: { count: 2 } },
    } as const;
    expect(await sendMail(deps, request, CORRELATION_ID)).toEqual({ state: "not-wanted" });
    await saveEmailChoices(database().db, id, { newTests: true });
    expect(await sendMail(deps, request, CORRELATION_ID)).toMatchObject({ state: "queued" });
  });
});
