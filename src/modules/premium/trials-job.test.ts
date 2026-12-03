import { randomUUID } from "node:crypto";

import { listNotifications } from "@/modules/notifications";
import { freshTestDatabase } from "@tests/support/database";
import { memoryLogger } from "@tests/support/memory-logger";

import { startTrial, TRIALS_ENDED_CRON, TRIALS_ENDED_TIME_ZONE, trialsEndedJob } from "./index";

/**
 * Ticket 15: the daily job that tells each Student once that their Trial has ended (stories 29
 * and 50). The Tier itself is read from the dates; the job only tells.
 */

const database = freshTestDatabase();
const CORRELATION_ID = "2c6f1f2e-3c4d-4e5f-8a9b-0c1d2e3f4a5b";
const envelope = { correlationId: CORRELATION_ID, data: {} };
const DAY = 24 * 60 * 60 * 1000;
const NOW = new Date("2026-12-10T06:00:00Z");
const days = (n: number): Date => new Date(NOW.getTime() + n * DAY);

function job(at: Date) {
  return trialsEndedJob({
    db: database().db,
    now: () => at,
    tierNames: () => Promise.resolve(["Basic", "Plus", "Max"] as const),
  });
}

async function trialFrom(studentId: string, at: Date): Promise<void> {
  await database().db.transaction((tx) =>
    startTrial(tx, { studentId, tierRank: 1, days: 3, at, consultancyLinkId: randomUUID() }),
  );
}

describe("the daily job: Trials that have ended (story 29)", () => {
  it("runs every day just after midnight, Nepal time", () => {
    expect(TRIALS_ENDED_CRON).toBe("10 0 * * *");
    expect(TRIALS_ENDED_TIME_ZONE).toBe("Asia/Kathmandu");
  });

  it("tells a Student whose Trial ran out, once, even when it runs twice", async () => {
    const over = randomUUID();
    const running = randomUUID();
    await trialFrom(over, days(-4));
    await trialFrom(running, days(-1));
    const memory = memoryLogger();
    await job(NOW).handle(envelope, memory.logger);
    await job(days(1)).handle(envelope, memory.logger);
    expect(await listNotifications(database().db, over)).toEqual([
      expect.objectContaining({
        kind: "trial",
        title: "Your Plus Trial has ended",
        text: "You are on Basic now, and every Result you earned stays. Send a Premium Request for Plus to carry on.",
        link: "/tiers",
        readAt: null,
      }),
    ]);
    expect(await listNotifications(database().db, running)).toEqual([]);
    expect(memory.lines()).toContainEqual(
      expect.objectContaining({
        message: "trial endings told",
        ended: 1,
        correlation_id: CORRELATION_ID,
      }),
    );
  });
});
