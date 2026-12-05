import { and, asc, getTableName, gt, isNull, lte, sql, type SQL } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";

import type { Executor } from "@/lib/db";

import { endOf, type PaidRank } from "./standing";
import { premiumPeriods } from "./tables";

/**
 * Premium Periods ending and ended (ticket 39; stories 58 and 163; spec, Tiers, Premium and the
 * Trial): which periods to tell their Student about, each marked as told in the same statement so
 * a period is told once however often the job runs. A period that a renewal or an upgrade carries
 * on (another period covers the moment it stops) never ends for its Student, so is never told.
 */

/** "Ending" is told this long before the end (story 163). */
export const REMINDER_BEFORE_MS = 3 * 24 * 60 * 60 * 1000;

/** "Ending this week" on the admin Overview (story 181). */
export const ENDING_SOON_MS = 7 * 24 * 60 * 60 * 1000;

/** One Premium Period to tell its Student about: its Tier and when it stops covering. */
export type TellPeriod = {
  readonly periodId: string;
  readonly studentId: string;
  readonly tierRank: PaidRank;
  readonly endsAt: Date;
};

/**
 * Columns named with their table, because Drizzle leaves a one-table statement's columns bare and
 * a bare column inside the sub-query would mean the other period's.
 */
const OWN = sql`${sql.identifier(getTableName(premiumPeriods))}`;
const NEXT = sql`${sql.identifier("next_period")}`;
const of = (table: SQL, column: PgColumn): SQL => sql`${table}.${sql.identifier(column.name)}`;
const endIn = (table: SQL): SQL =>
  sql`least(${of(table, premiumPeriods.endsAt)}, coalesce(${of(table, premiumPeriods.endedEarlyAt)}, ${of(table, premiumPeriods.endsAt)}))`;

/** Another of the Student's periods covers the moment this one stops: it is carried on. */
function carriedOn(): SQL<boolean> {
  const same = (column: PgColumn) => sql`${of(NEXT, column)} = ${of(OWN, column)}`;
  const other = sql`${of(NEXT, premiumPeriods.id)} <> ${of(OWN, premiumPeriods.id)}`;
  const covers = sql`${of(NEXT, premiumPeriods.startsAt)} <= ${endIn(OWN)} and ${endIn(NEXT)} > ${endIn(OWN)}`;
  return sql<boolean>`exists (select 1 from ${premiumPeriods} as ${NEXT} where ${same(premiumPeriods.studentId)} and ${other} and ${covers})`;
}

const told = {
  periodId: premiumPeriods.id,
  studentId: premiumPeriods.studentId,
  tierRank: premiumPeriods.tierRank,
  endsAt: endOf(premiumPeriods).mapWith(premiumPeriods.endsAt),
} as const;

const paid = (rank: number): PaidRank => (rank === 2 ? 2 : 1);

/**
 * The periods that end within three days and have not been told so (story 163), now marked as
 * told. One ended early, already over, or carried on by another is left alone.
 */
export async function noticeEndingPeriods(db: Executor, at: Date): Promise<readonly TellPeriod[]> {
  const rows = await db
    .update(premiumPeriods)
    .set({ reminderSentAt: at })
    .where(
      and(
        isNull(premiumPeriods.reminderSentAt),
        isNull(premiumPeriods.endedEarlyAt),
        gt(premiumPeriods.endsAt, at),
        lte(premiumPeriods.endsAt, new Date(at.getTime() + REMINDER_BEFORE_MS)),
        sql`not ${carriedOn()}`,
      ),
    )
    .returning(told);
  return rows.map((row) => ({ ...row, tierRank: paid(row.tierRank) }));
}

/**
 * The periods that have stopped covering and have not been seen to, now all marked as seen; of
 * them, the ones to email (story 163): not ended early by an Admin or an upgrade (the Student was
 * told then), and not carried on by a renewal.
 */
export async function noticeEndedPeriods(db: Executor, at: Date): Promise<readonly TellPeriod[]> {
  const rows = await db
    .update(premiumPeriods)
    .set({ endNoticedAt: at })
    .where(and(isNull(premiumPeriods.endNoticedAt), lte(endOf(premiumPeriods), at)))
    .returning({
      ...told,
      endedEarly: sql<boolean>`${of(OWN, premiumPeriods.endedEarlyAt)} is not null`,
      carriedOn: carriedOn(),
    });
  return rows
    .filter((row) => !row.endedEarly && !row.carriedOn)
    .map((row) => ({
      periodId: row.periodId,
      studentId: row.studentId,
      tierRank: paid(row.tierRank),
      endsAt: row.endsAt,
    }));
}

/**
 * The periods that stop covering within the week, soonest first, for the admin Overview (story
 * 181). Only reads: one ended early, already over, or carried on by another is left out, as the
 * reminder leaves it out.
 */
export async function periodsEndingSoon(db: Executor, at: Date): Promise<readonly TellPeriod[]> {
  const rows = await db
    .select(told)
    .from(premiumPeriods)
    .where(
      and(
        isNull(premiumPeriods.endedEarlyAt),
        gt(premiumPeriods.endsAt, at),
        lte(premiumPeriods.endsAt, new Date(at.getTime() + ENDING_SOON_MS)),
        sql`not ${carriedOn()}`,
      ),
    )
    .orderBy(asc(premiumPeriods.endsAt), asc(premiumPeriods.id));
  return rows.map((row) => ({ ...row, tierRank: paid(row.tierRank) }));
}
