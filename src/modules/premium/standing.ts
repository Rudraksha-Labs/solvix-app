import { and, desc, eq, gt, lte, sql, type SQL } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";

import type { Executor } from "@/lib/db";
import type { TierRank } from "@/lib/forms/settings";

import { premiumPeriods, trials } from "./tables";

/** A paid Tier's rank: 1 the lower, 2 the higher (DS-9). */
export type PaidRank = Exclude<TierRank, 0>;

/**
 * Where a Student stands at a moment (spec, Data: Premium Period): the rank of the Premium
 * Period covering it, else of the Trial covering it, else 0 (Basic); whether that is a Trial;
 * and when what covers it ends (null on Basic).
 */
export type PremiumStanding = {
  readonly rank: TierRank;
  readonly trial: boolean;
  readonly endsAt: Date | null;
};

const BASIC: PremiumStanding = { rank: 0, trial: false, endsAt: null };

/** The moment a Premium Period or a Trial stops covering: its end, or when it was ended early. */
export function endOf(table: typeof premiumPeriods | typeof trials): SQL<Date> {
  return sql<Date>`least(${table.endsAt}, coalesce(${table.endedEarlyAt}, ${table.endsAt}))`;
}

export function covering(
  table: typeof premiumPeriods | typeof trials,
  studentId: string,
  at: Date,
): SQL | undefined {
  return and(eq(table.studentId, studentId), lte(table.startsAt, at), gt(endOf(table), at));
}

function rankOf(value: number): PaidRank {
  return value === 2 ? 2 : 1;
}

async function coveringOne(
  db: Executor,
  table: typeof premiumPeriods | typeof trials,
  where: { readonly studentId: string; readonly at: Date },
  order: readonly PgColumn[],
): Promise<{ readonly rank: PaidRank; readonly endsAt: Date } | null> {
  const [row] = await db
    .select({ rank: table.tierRank, endsAt: endOf(table).mapWith(table.endsAt) })
    .from(table)
    .where(covering(table, where.studentId, where.at))
    .orderBy(...order.map((column) => desc(column)))
    .limit(1);
  return row === undefined ? null : { rank: rankOf(row.rank), endsAt: row.endsAt };
}

/**
 * A Student's Tier at a moment (spec, Tiers, Premium and the Trial): read from the dates, so a
 * Student is on Basic the moment a Premium Period or Trial ends, with no job needed. At a
 * renewal's meeting point the later Premium Period answers.
 */
export async function tierAt(db: Executor, studentId: string, at: Date): Promise<PremiumStanding> {
  const where = { studentId, at };
  const period = await coveringOne(db, premiumPeriods, where, [
    premiumPeriods.startsAt,
    premiumPeriods.tierRank,
  ]);
  if (period !== null) return { ...period, trial: false };
  const trial = await coveringOne(db, trials, where, [trials.startsAt]);
  return trial === null ? BASIC : { ...trial, trial: true };
}

type Early = { readonly endedEarlyAt?: Date; readonly endedEarlyReason?: string };

export type PremiumPeriodRecord = Early & {
  readonly studentId: string;
  readonly tierRank: PaidRank;
  readonly startsAt: Date;
  readonly endsAt: Date;
  readonly createdBy: string;
  readonly requestId?: string;
};

export type TrialRecord = Early & {
  readonly studentId: string;
  readonly tierRank: PaidRank;
  readonly startsAt: Date;
  readonly endsAt: Date;
  readonly consultancyLinkId?: string;
  readonly startedBy?: string;
  readonly reason?: string;
};

/**
 * Write a Premium Period as given. The bare record that Activation (ticket 38) builds on; until
 * then only tests create Premium Periods. Refused by the database when it ends before it starts.
 */
export async function recordPremiumPeriod(
  db: Executor,
  record: PremiumPeriodRecord,
): Promise<{ readonly id: string }> {
  const [row] = await db.insert(premiumPeriods).values(record).returning({ id: premiumPeriods.id });
  if (row === undefined) throw new Error("The Premium Period was not written.");
  return row;
}

/**
 * Write a Trial as given. The bare record that approving a Consultancy Link (ticket 15) and an
 * Admin's Trial (ticket 40) build on; until then only tests create Trials. Refused by the
 * database for a second Trial of the same Student.
 */
export async function recordTrial(
  db: Executor,
  record: TrialRecord,
): Promise<{ readonly id: string }> {
  const [row] = await db.insert(trials).values(record).returning({ id: trials.id });
  if (row === undefined) throw new Error("The Trial was not written.");
  return row;
}
