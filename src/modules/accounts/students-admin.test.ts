import { randomUUID } from "node:crypto";

import { eq } from "drizzle-orm";

import { adminActionsAbout } from "@/lib/admin-actions";
import { freshTestDatabase } from "@tests/support/database";
import { HOSTILE_STRINGS } from "@tests/support/hostile-input";

import { findStudents, setStudentActive, studentAccount } from "./index";
import { sessions, users } from "./tables";

// Ticket 40 (stories 182, 183, 184 and 189): an Admin finds Students by name or email, a page at a
// time, newest first, with the other modules' filters given as ids; opens one; and deactivates
// or reactivates their account, which ends their sessions and is recorded with the reason.

const database = freshTestDatabase();
const DAY = 24 * 60 * 60 * 1000;
const start = new Date("2026-11-01T09:00:00Z");
let counter = 0;

async function aPerson(name: string, extra: Partial<typeof users.$inferInsert> = {}) {
  counter += 1;
  const createdAt = new Date(start.getTime() + counter * DAY);
  const [row] = await database()
    .db.insert(users)
    .values({
      name,
      email: `person${String(counter)}@example.com`,
      role: "student",
      createdAt,
      updatedAt: createdAt,
      ...extra,
    })
    .returning({ id: users.id, email: users.email });
  if (row === undefined) throw new Error("no row");
  return row;
}

const everyone = { query: "", include: null, exclude: null, offset: 0, limit: 25 } as const;

describe("finding Students (stories 182 and 183)", () => {
  it("lists every Student newest first, a page at a time, never an Admin", async () => {
    const { db } = database();
    const sita = await aPerson("Sita Gurung");
    const ram = await aPerson("Ram Thapa", { active: false });
    await aPerson("Boss", { role: "admin" });
    const found = await findStudents(db, everyone);
    expect(found.total).toBe(2);
    expect(found.rows.map((row) => row.id)).toEqual([ram.id, sita.id]);
    expect(found.rows[0]).toMatchObject({ name: "Ram Thapa", email: ram.email, active: false });
    expect(found.rows[1]?.joinedAt).toBeInstanceOf(Date);
    const second = await findStudents(db, { ...everyone, offset: 1, limit: 1 });
    expect(second).toEqual({ total: 2, rows: [expect.objectContaining({ id: sita.id })] });
  });
});

describe("searching and filtering", () => {
  it("searches the name or the email, ignoring case, and treats % and _ as letters", async () => {
    const { db } = database();
    const anita = await aPerson("Anita Rai");
    const bikash = await aPerson("Bikash 100%_done");
    const names = async (query: string) =>
      (await findStudents(db, { ...everyone, query })).rows.map((row) => row.id);
    expect(await names("ANITA")).toEqual([anita.id]);
    expect(await names(bikash.email.toUpperCase())).toEqual([bikash.id]);
    expect(await names("100%_")).toEqual([bikash.id]);
    expect(await names("%")).toEqual([bikash.id]);
    expect(await names("_")).toEqual([bikash.id]);
    for (const query of HOSTILE_STRINGS) expect(await names(query)).toEqual([]);
  });

  it("keeps to the ids given, and leaves out the ids excluded, however many", async () => {
    const one = await aPerson("Filter One");
    const two = await aPerson("Filter Two");
    const find = (ids: { include?: string[]; exclude?: string[] }) =>
      findStudents(database().db, { ...everyone, query: "Filter", ...ids });
    const ids = async (found: ReturnType<typeof find>) => (await found).rows.map((row) => row.id);
    expect(await ids(find({ include: [one.id, randomUUID()] }))).toEqual([one.id]);
    const many = Array.from({ length: 70_000 }, () => randomUUID());
    expect(await ids(find({ exclude: [...many, one.id] }))).toEqual([two.id]);
    expect(await find({ include: [] })).toEqual({ total: 0, rows: [] });
    expect((await find({ include: ["1 OR 1=1"] })).total).toBe(0);
  });
});

describe("one Student's account (story 184)", () => {
  it("answers the details, or null for an Admin, an unknown id or one that is not an id", async () => {
    const { db } = database();
    const sita = await aPerson("Sita Account", { emailVerified: true });
    const boss = await aPerson("Boss Account", { role: "admin" });
    expect(await studentAccount(db, sita.id)).toMatchObject({
      id: sita.id,
      name: "Sita Account",
      email: sita.email,
      active: true,
      confirmed: true,
    });
    expect(await studentAccount(db, boss.id)).toBeNull();
    expect(await studentAccount(db, randomUUID())).toBeNull();
    expect(await studentAccount(db, "nope")).toBeNull();
  });
});

describe("deactivating and reactivating a Student (story 189)", () => {
  const at = new Date("2026-12-05T10:00:00Z");

  it("ends every session at once, records who, when and why, and keeps the data", async () => {
    const { db } = database();
    const adminId = randomUUID();
    const sita = await aPerson("Sita Deactivated");
    await db.insert(sessions).values({
      token: randomUUID(),
      userId: sita.id,
      expiresAt: new Date(Date.now() + DAY),
      createdAt: at,
      updatedAt: at,
    });
    const change = { adminId, studentId: sita.id, at };
    expect(await setStudentActive(db, { ...change, active: false, reason: "Shared it" })).toEqual({
      ok: true,
      name: "Sita Deactivated",
    });
    expect(await studentAccount(db, sita.id)).toMatchObject({ active: false });
    expect(await db.select().from(sessions).where(eq(sessions.userId, sita.id))).toEqual([]);
    expect(await setStudentActive(db, { ...change, active: true, reason: null })).toMatchObject({
      ok: true,
    });
    expect(await studentAccount(db, sita.id)).toMatchObject({ active: true });
    const lines = await adminActionsAbout(db, "student", sita.id);
    expect(lines.map((line) => [line.what, line.reason])).toEqual([
      ["Deactivated the account", "Shared it"],
      ["Reactivated the account", null],
    ]);
  });

  it("does nothing twice: an account already in that state is left alone and not recorded", async () => {
    const { db } = database();
    const sita = await aPerson("Sita Twice");
    const change = { adminId: randomUUID(), studentId: sita.id, at, reason: null };
    expect(await setStudentActive(db, { ...change, active: true })).toMatchObject({ ok: true });
    expect(await adminActionsAbout(db, "student", sita.id)).toEqual([]);
  });

  it("is 'not found' for an Admin, an unknown id or one that is not an id", async () => {
    const { db } = database();
    const boss = await aPerson("Boss Kept", { role: "admin" });
    const change = { adminId: randomUUID(), at, active: false, reason: "Some reason" };
    for (const studentId of [boss.id, randomUUID(), "1 OR 1=1"])
      expect(await setStudentActive(db, { ...change, studentId })).toEqual({
        ok: false,
        reason: "not-found",
      });
    expect(await studentAccount(db, boss.id)).toBeNull();
  });
});
