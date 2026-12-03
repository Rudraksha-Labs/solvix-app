import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";
import { z } from "zod";

import { connectDatabase, type Database } from "@/lib/db";
import { sendJob, startQueue } from "@/lib/jobs";
import { createLogger, newCorrelationId } from "@/lib/logger";
import { recordPremiumPeriod, recordTrial, TRIALS_ENDED, type PaidRank } from "@/modules/premium";

const DATABASE_URL =
  process.env["E2E_DATABASE_URL"] ?? "postgres://solvix:solvix@localhost:5433/solvix";

const DAY = 24 * 60 * 60 * 1000;
const idRow = z.strictObject({ id: z.uuid() });

async function withStudent(email: string, act: (db: Database, id: string) => Promise<unknown>) {
  const connection = connectDatabase(DATABASE_URL, 1);
  try {
    const found = await connection.db.execute(sql`select id from users where email = ${email}`);
    await act(connection.db, idRow.parse(found.rows[0]).id);
  } finally {
    await connection.close();
  }
}

/**
 * Give one Student a Trial running from now for `days`, as approving a Consultancy Link does
 * (ticket 15), for tests about the Trial's look rather than the approval.
 */
export async function giveTrial(email: string, tierRank: PaidRank, days: number): Promise<void> {
  const startsAt = new Date();
  const endsAt = new Date(startsAt.getTime() + days * DAY);
  await withStudent(email, (db, studentId) =>
    recordTrial(db, { studentId, tierRank, startsAt, endsAt }),
  );
}

/** Give one Student a Premium Period running from now for `days`, as Activation will (ticket 38). */
export async function givePremium(email: string, tierRank: PaidRank, days: number): Promise<void> {
  const startsAt = new Date();
  const endsAt = new Date(startsAt.getTime() + days * DAY);
  await withStudent(email, (db, studentId) =>
    recordPremiumPeriod(db, { studentId, tierRank, startsAt, endsAt, createdBy: randomUUID() }),
  );
}

/**
 * Move one Student's Trial into the past, as if the clock had moved past its end (ticket 15): it
 * keeps its length and ended a minute ago. The Tier is read from the dates, so nothing else is
 * needed for the Student to be on Basic.
 */
export async function moveTrialPastItsEnd(email: string): Promise<void> {
  await withStudent(email, (db, studentId) =>
    db.execute(sql`update trials
      set starts_at = now() - (ends_at - starts_at) - interval '1 minute',
          ends_at = now() - interval '1 minute'
      where student_id = ${studentId}`),
  );
}

/** Queue one run of the daily job that tells Students their Trial ended (ticket 15). */
export async function runTrialsEnded(): Promise<void> {
  const logger = createLogger({ source: "app", level: "error" });
  const queue = await startQueue({ databaseUrl: DATABASE_URL, logger });
  try {
    await sendJob(queue, TRIALS_ENDED, {}, newCorrelationId());
  } finally {
    await queue.stop({ graceful: false, wait: true });
  }
}
