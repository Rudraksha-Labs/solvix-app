import { freshTestDatabase } from "@tests/support/database";

import { lastWorkerRun, recordWorkerRun } from "./heartbeat";

const database = freshTestDatabase();

describe("the worker's heartbeat", () => {
  it("is null before the worker ever ran", async () => {
    expect(await lastWorkerRun(database().db, "never")).toBeNull();
  });

  it("keeps only the latest run", async () => {
    const first = new Date("2026-12-02T10:00:00Z");
    const second = new Date("2026-12-02T10:01:00Z");
    await recordWorkerRun(database().db, first);
    await recordWorkerRun(database().db, second);
    expect(await lastWorkerRun(database().db)).toEqual(second);
  });
});
