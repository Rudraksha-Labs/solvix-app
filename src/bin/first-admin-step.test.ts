import { connectDatabase } from "@/lib/db";
import { freshTestDatabase } from "@tests/support/database";
import { memoryLogger } from "@tests/support/memory-logger";

import { firstAdminStep } from "./first-admin-step";

const database = freshTestDatabase();
const VALUES = {
  FIRST_ADMIN_NAME: "Asha Admin",
  FIRST_ADMIN_EMAIL: "asha@solvix.example",
  FIRST_ADMIN_PASSWORD: "first-admin-password",
};

describe("the migrate step's first Admin (story 173)", () => {
  it("creates the Admin once, and leaves it alone on the next deploy", async () => {
    const memory = memoryLogger();
    const deps = { db: database().db, logger: memory.logger };
    expect(await firstAdminStep(deps, VALUES)).toBe("created");
    expect(await firstAdminStep(deps, { ...VALUES, FIRST_ADMIN_NAME: "Changed" })).toBe("exists");
    expect(memory.text()).not.toContain(VALUES.FIRST_ADMIN_PASSWORD);
    expect(memory.text()).not.toContain(VALUES.FIRST_ADMIN_EMAIL);
  });

  it("skips without the values, and with wrong ones, without stopping the deploy", async () => {
    const deps = { db: database().db, logger: memoryLogger().logger };
    expect(await firstAdminStep(deps, {})).toBe("skipped");
    expect(await firstAdminStep(deps, { ...VALUES, FIRST_ADMIN_EMAIL: "nope" })).toBe("invalid");
  });

  it("never throws, even when the database cannot be reached", async () => {
    const memory = memoryLogger();
    const broken = connectDatabase("postgres://127.0.0.1:1/nothing-listens-here", 1);
    const outcome = await firstAdminStep({ db: broken.db, logger: memory.logger }, VALUES);
    await broken.close();
    expect(outcome).toBe("failed");
    expect(memory.text()).toContain("first Admin failed");
    expect(memory.text()).not.toContain(VALUES.FIRST_ADMIN_PASSWORD);
  });
});
