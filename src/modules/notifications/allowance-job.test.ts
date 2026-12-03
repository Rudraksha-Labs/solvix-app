import { randomUUID } from "node:crypto";

import { freshTestDatabase } from "@tests/support/database";
import { memoryLogger } from "@tests/support/memory-logger";

import {
  ALLOWANCE_RESTARTED_CRON,
  ALLOWANCE_RESTARTED_TIME_ZONE,
  allowanceRestartedJob,
  listNotifications,
} from "./index";

const database = freshTestDatabase();
const CORRELATION_ID = "2c6f1f2e-3c4d-4e5f-8a9b-0c1d2e3f4a5b";
const envelope = { correlationId: CORRELATION_ID, data: {} };
// 00:05 on 1 December in Kathmandu.
const firstOfDecember = new Date("2026-11-30T18:20:00Z");

describe("the monthly job: the Monthly Allowance has started again (story 50, story 55)", () => {
  it("runs at five past midnight on the first day of each month, Nepal time", () => {
    expect(ALLOWANCE_RESTARTED_CRON).toBe("5 0 1 * *");
    expect(ALLOWANCE_RESTARTED_TIME_ZONE).toBe("Asia/Kathmandu");
  });

  const students = [randomUUID(), randomUUID(), randomUUID()];
  const clock = { now: firstOfDecember };

  function job(): ReturnType<typeof allowanceRestartedJob> {
    return allowanceRestartedJob({
      db: database().db,
      now: () => clock.now,
      studentIds: () => Promise.resolve(students),
    });
  }

  it("tells every Student once, even when it runs twice, and again next month", async () => {
    const memory = memoryLogger();
    await job().handle(envelope, memory.logger);
    await job().handle(envelope, memory.logger);
    for (const student of students) {
      const list = await listNotifications(database().db, student);
      expect(list).toHaveLength(1);
      expect(list[0]).toMatchObject({
        kind: "allowance",
        title: "A new month has started",
        text: "Your Monthly Allowance has started again.",
        link: "/tests",
        readAt: null,
      });
    }
    expect(memory.lines()).toContainEqual(
      expect.objectContaining({
        message: "allowance notifications written",
        month: "2026-12",
        students: 3,
        written: 3,
        correlation_id: CORRELATION_ID,
      }),
    );
    expect(memory.lines()).toContainEqual(
      expect.objectContaining({ message: "allowance notifications written", written: 0 }),
    );
    clock.now = new Date("2026-12-31T18:20:00Z");
    await job().handle(envelope, memory.logger);
    expect(await listNotifications(database().db, students[0] ?? "")).toHaveLength(2);
  });
});
