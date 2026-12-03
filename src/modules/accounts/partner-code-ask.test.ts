import { randomUUID } from "node:crypto";

import { eq } from "drizzle-orm";

import { freshTestDatabase } from "@tests/support/database";

import { partnerCodeAskDue, recordPartnerCodeAsked, studentsByIds } from "./index";
import { users } from "./tables";

/**
 * Ticket 13: Accounts keeps whether the Partner Code pop-up has been shown (story 3, decision
 * 120): due on a new Student's first arrival, recorded when shown, never again; never for an
 * Admin. And the Students a Consultancy's page lists, by id.
 */

const database = freshTestDatabase();
const at = new Date("2026-12-03T09:00:00Z");

async function person(
  email: string,
  role: "student" | "admin" = "student",
  askedAt: Date | null = null,
): Promise<string> {
  const [row] = await database()
    .db.insert(users)
    .values({
      name: "Sita Gurung",
      email,
      role,
      createdAt: at,
      updatedAt: at,
      partnerCodeAskedAt: askedAt,
    })
    .returning({ id: users.id });
  return row?.id ?? "";
}

describe("the Partner Code pop-up, shown once (story 3)", () => {
  it("is due for a new Student, and no longer once recorded as shown", async () => {
    const { db } = database();
    const id = await person("new@example.com");
    expect(await partnerCodeAskDue(db, id)).toBe(true);
    expect(await recordPartnerCodeAsked(db, id)).toBe(true);
    expect(await partnerCodeAskDue(db, id)).toBe(false);
  });

  it("keeps the first time it was shown", async () => {
    const { db } = database();
    const id = await person("twice@example.com");
    await recordPartnerCodeAsked(db, id, new Date("2026-12-03T10:00:00Z"));
    await recordPartnerCodeAsked(db, id, new Date("2026-12-04T10:00:00Z"));
    const [row] = await db.select().from(users).where(eq(users.id, id));
    expect(row?.partnerCodeAskedAt).toEqual(new Date("2026-12-03T10:00:00Z"));
  });

  it("is never due for a Student already asked, an Admin, or an id that is no one's", async () => {
    const { db } = database();
    const asked = await person("asked@example.com", "student", at);
    const admin = await person("admin@example.com", "admin");
    expect(await partnerCodeAskDue(db, asked)).toBe(false);
    expect(await partnerCodeAskDue(db, admin)).toBe(false);
    expect(await partnerCodeAskDue(db, randomUUID())).toBe(false);
    expect(await partnerCodeAskDue(db, "1 OR 1=1")).toBe(false);
    expect(await recordPartnerCodeAsked(db, admin)).toBe(false);
    expect(await recordPartnerCodeAsked(db, "x")).toBe(false);
  });
});

describe("Students by id (story 197)", () => {
  it("answers each Student's name, email and joined date, never an Admin's", async () => {
    const { db } = database();
    const sita = await person("sita.list@example.com");
    const admin = await person("admin.list@example.com", "admin");
    const found = await studentsByIds(db, [sita, admin, randomUUID(), "not-an-id"]);
    expect(found).toEqual([
      { id: sita, name: "Sita Gurung", email: "sita.list@example.com", joinedAt: at },
    ]);
    expect(await studentsByIds(db, [])).toEqual([]);
  });
});
