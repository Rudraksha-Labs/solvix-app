import { randomUUID } from "node:crypto";

import { freshTestDatabase } from "@tests/support/database";
import { HOSTILE_STRINGS } from "@tests/support/hostile-input";

import { adminActionEntry, adminActionsAbout, recordAdminAction } from "./index";

const database = freshTestDatabase();

describe("the Admin action record (spec, Data: Admin action)", () => {
  it("keeps who did what to which record, when and why, oldest first", async () => {
    const adminId = randomUUID();
    const subjectId = randomUUID();
    const first = new Date("2026-12-02T09:00:00Z");
    const second = new Date("2026-12-02T10:00:00Z");
    const line = { adminId, subject: "admin", subjectId } as const;
    await recordAdminAction(database().db, { ...line, what: "reactivated", at: second });
    await recordAdminAction(database().db, {
      ...line,
      what: "deactivated",
      reason: "Left the team",
      at: first,
    });
    expect(await adminActionsAbout(database().db, "admin", subjectId)).toEqual([
      { ...line, what: "deactivated", reason: "Left the team", at: first },
      { ...line, what: "reactivated", reason: null, at: second },
    ]);
  });

  it("keeps hostile text as plain data", async () => {
    const subjectId = randomUUID();
    for (const reason of HOSTILE_STRINGS)
      await recordAdminAction(database().db, {
        adminId: randomUUID(),
        subject: "student",
        subjectId,
        what: "deactivated",
        reason,
        at: new Date(),
      });
    const kept = await adminActionsAbout(database().db, "student", subjectId);
    expect(kept.map((line) => line.reason).sort()).toEqual([...HOSTILE_STRINGS].sort());
  });

  it.each([
    ["an unknown subject", { subject: "planet" }],
    ["an admin id that is not one", { adminId: "1 OR 1=1" }],
    ["an empty what", { what: " " }],
    ["an over-long reason", { reason: "x".repeat(1001) }],
    ["an unknown field", { extra: true }],
  ])("refuses %s", (_case, change) => {
    const entry = {
      adminId: randomUUID(),
      subject: "admin",
      subjectId: null,
      what: "invited an Admin",
      at: new Date(),
      ...change,
    };
    expect(adminActionEntry.safeParse(entry).success).toBe(false);
  });
});
