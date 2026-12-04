import { connectDatabase } from "@/lib/db";
import { freshTestDatabase } from "@tests/support/database";
import { memoryLogger } from "@tests/support/memory-logger";

import { settingsStep } from "./settings-step";

const database = freshTestDatabase();

describe("the migrate step's Settings (TRD 5.3)", () => {
  it("seeds the starting values on first deploy, and nothing on the next", async () => {
    const memory = memoryLogger();
    const deps = { db: database().db, logger: memory.logger };
    expect(await settingsStep(deps)).toEqual([
      "tiers",
      "premium",
      "trial",
      "bandTables",
      "aiProvider",
    ]);
    expect(await settingsStep(deps)).toEqual([]);
    expect(memory.text()).toContain("settings seeded");
  });

  it("never throws, even when the database cannot be reached", async () => {
    const memory = memoryLogger();
    const broken = connectDatabase("postgres://127.0.0.1:1/nothing-listens-here", 1);
    const outcome = await settingsStep({ db: broken.db, logger: memory.logger });
    await broken.close();
    expect(outcome).toBe("failed");
    expect(memory.text()).toContain("settings seeding failed");
  });
});
