import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";
import { z } from "zod";

import { connectDatabase, type Database } from "@/lib/db";
import { recordPremiumPeriod, recordTrial, type PaidRank } from "@/modules/premium";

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
 * Give one Student a Trial running from now for `days`, as approving a Consultancy Link will
 * (ticket 15). Until then tests create Trials directly (ticket 14).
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
