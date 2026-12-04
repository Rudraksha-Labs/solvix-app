import { freshTestDatabase } from "@tests/support/database";

import { activeAdminEmails, adminNamesByIds, allStudentIds, newTestsRecipients } from "./index";
import { users } from "./tables";

const database = freshTestDatabase();
const at = new Date("2026-12-03T09:00:00Z");

function person(email: string, role: "student" | "admin", active = true) {
  return { name: "Someone", email, role, active, createdAt: at, updatedAt: at };
}

describe("every Student, for news sent to all of them (ticket 11)", () => {
  it("answers each active Student's id, never an Admin's", async () => {
    const { db } = database();
    const rows = await db
      .insert(users)
      .values([
        person("sita@example.com", "student"),
        person("ram@example.com", "student"),
        person("gone@example.com", "student", false),
        person("admin@example.com", "admin"),
      ])
      .returning({ id: users.id, email: users.email });
    const ids = (await allStudentIds(db)).toSorted();
    const expected = rows
      .filter((row) => row.email === "sita@example.com" || row.email === "ram@example.com")
      .map((row) => row.id)
      .toSorted();
    expect(ids).toEqual(expected);
  });
});

describe("Admins' names, for who decided something (ticket 15)", () => {
  it("answers the names of these Admins by id, never a Student's", async () => {
    const { db } = database();
    const rows = await db
      .insert(users)
      .values([
        { ...person("boss@example.com", "admin"), name: "Bikash Admin" },
        { ...person("pupil@example.com", "student"), name: "Sita Student" },
      ])
      .returning({ id: users.id, email: users.email });
    const ids = rows.map((row) => row.id);
    const names = await adminNamesByIds(db, [...ids, "not-an-id"]);
    expect([...names.values()]).toEqual(["Bikash Admin"]);
    expect(await adminNamesByIds(db, [])).toEqual(new Map());
  });
});

describe("who is emailed about new Tests (ticket 18; story 23, decision 112)", () => {
  it("answers only active, confirmed Students who switched the email on, with their address", async () => {
    const { db } = database();
    const on = { emailNewTests: true, emailVerified: true };
    await db.insert(users).values([
      { ...person("wants@example.com", "student"), ...on },
      { ...person("quiet@example.com", "student"), emailVerified: true },
      { ...person("unconfirmed@example.com", "student"), emailNewTests: true },
      { ...person("left@example.com", "student", false), ...on },
      { ...person("staff@example.com", "admin"), ...on },
    ]);
    const recipients = await newTestsRecipients(db);
    expect(recipients.map((item) => item.email)).toEqual(["wants@example.com"]);
    expect(recipients[0]?.studentId).toMatch(/^[0-9a-f-]{36}$/);
  });
});

describe("the Admins told when a Listening recording cannot be played (ticket 26)", () => {
  it("answers every active Admin's address, never a Student's or a former Admin's", async () => {
    const { db } = database();
    await db.delete(users);
    await db
      .insert(users)
      .values([
        person("one@solvix.test", "admin"),
        person("two@solvix.test", "admin"),
        person("former@solvix.test", "admin", false),
        { ...person("student@example.com", "student"), emailVerified: true },
      ]);
    expect([...(await activeAdminEmails(db))].sort()).toEqual([
      "one@solvix.test",
      "two@solvix.test",
    ]);
  });
});
