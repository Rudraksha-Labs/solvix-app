import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";
import { z } from "zod";

import { connectDatabase, type Database } from "@/lib/db";
import { PRICE_LINE_START } from "@/lib/forms/price-line";
import { sendJob, startQueue } from "@/lib/jobs";
import { createLogger, newCorrelationId } from "@/lib/logger";
import {
  PREMIUM_ENDINGS,
  recordPremiumPeriod,
  recordTrial,
  TRIALS_ENDED,
  type PaidRank,
} from "@/modules/premium";
import { changeSetting, readSetting } from "@/modules/settings";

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

/**
 * Give one Student a Premium Period running from now for `days`, as Activation does (ticket 38),
 * for tests about a paying Student's look rather than the approval.
 */
export async function givePremium(email: string, tierRank: PaidRank, days: number): Promise<void> {
  const startsAt = new Date();
  const endsAt = new Date(startsAt.getTime() + days * DAY);
  await withStudent(email, (db, studentId) =>
    recordPremiumPeriod(db, { studentId, tierRank, startsAt, endsAt, createdBy: randomUUID() }),
  );
}

/** One Student's id, to open their page on the admin side. */
export async function studentIdOf(email: string): Promise<string> {
  let id = "";
  await withStudent(email, (_db, studentId) => {
    id = studentId;
    return Promise.resolve();
  });
  return id;
}

/** The id of one Student's waiting Premium Request, to open it on the Admin's page. */
export async function waitingRequestOf(email: string): Promise<string> {
  let id = "";
  await withStudent(email, async (db, studentId) => {
    const found = await db.execute(
      sql`select id from premium_requests where student_id = ${studentId} and state = 'waiting'`,
    );
    id = idRow.parse(found.rows[0]).id;
  });
  return id;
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

const HOW_TO_PAY = "Pay with your bank app to Solvix, account 0101, then attach a picture.";

/**
 * Give the paid Tiers a price and write how to pay (ticket 37), as an Admin does in Settings
 * before launch, so the Tiers page and the Premium Request page show their sums. Kept as set.
 */
export async function setPricesAndHowToPay(): Promise<void> {
  const connection = connectDatabase(DATABASE_URL, 1);
  const admin = { id: randomUUID(), name: "E2E" };
  try {
    const tiers = await readSetting(connection.db, "tiers");
    const value = tiers.map((tier, rank) => ({ ...tier, price: [null, 1500, 2500][rank] ?? null }));
    await changeSetting(connection.db, { key: "tiers", value, admin });
    const premium = await readSetting(connection.db, "premium");
    await changeSetting(connection.db, {
      key: "premium",
      value: { ...premium, paymentInstructions: HOW_TO_PAY, priceLine: PRICE_LINE_START },
      admin,
    });
  } finally {
    await connection.close();
  }
}

/**
 * Turn off the Admins that earlier runs invited (addresses at example.com, made more than an hour
 * ago), so a Premium Request emails a handful of Admins and not every one ever invited by a test.
 * The worker sends one mail about every two seconds, and a hundred Admin mails would hold back
 * the Students' sign-up codes for minutes. Admins a running spec has just invited stay active.
 */
export async function retireOldTestAdmins(): Promise<void> {
  const connection = connectDatabase(DATABASE_URL, 1);
  try {
    await connection.db.execute(sql`update users set active = false
      where role = 'admin' and active and email like '%@example.com'
        and created_at < now() - interval '1 hour'`);
  } finally {
    await connection.close();
  }
}

/**
 * Move one Student's Premium Periods into the past, as if the clock had moved past their end
 * (ticket 39): each keeps its length and ended a minute ago. The Tier is read from the dates, so
 * the Student is on the free Tier at once; the hourly job then tells them.
 */
export async function movePremiumPastItsEnd(email: string): Promise<void> {
  await withStudent(email, (db, studentId) =>
    db.execute(sql`update premium_periods
      set starts_at = now() - (ends_at - starts_at) - interval '1 minute',
          ends_at = now() - interval '1 minute'
      where student_id = ${studentId}`),
  );
}

/** Queue one run of the hourly job that tells Students their Premium Period ends or ended. */
export async function runPremiumEndings(): Promise<void> {
  const logger = createLogger({ source: "app", level: "error" });
  const queue = await startQueue({ databaseUrl: DATABASE_URL, logger });
  try {
    await sendJob(queue, PREMIUM_ENDINGS, {}, newCorrelationId());
  } finally {
    await queue.stop({ graceful: false, wait: true });
  }
}
