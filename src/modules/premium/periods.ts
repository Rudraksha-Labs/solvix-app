import { and, asc, desc, eq, gt, inArray, isNull, lte } from "drizzle-orm";
import { z } from "zod";

import type { Executor } from "@/lib/db";
import { PERIOD_MONTHS } from "@/lib/forms/settings";

import type { LivePeriod } from "./plan";
import { endOf, type PaidRank } from "./standing";
import { premiumPeriods, trials } from "./tables";

/**
 * Premium Periods as Activation and an Admin's changes need them (ticket 38): the Student's live
 * periods, writing one, ending some now, ending a running Trial, and a Student's periods for the
 * admin pages. Used inside the transactions of `decide.ts` and `admin-premium.ts`.
 */

export const idSchema = z.uuid();
export const rankSchema = z.union([z.literal(1), z.literal(2)]);
export const monthsSchema = z
  .int()
  .refine((months) => PERIOD_MONTHS.some((allowed) => allowed === months));

const rankOf = (value: number): PaidRank => (value === 2 ? 2 : 1);

/** The Student's Premium Periods that cover now or later and were not ended, by their start. */
export async function liveChain(
  db: Executor,
  studentId: string,
  at: Date,
): Promise<readonly LivePeriod[]> {
  const rows = await db
    .select({
      id: premiumPeriods.id,
      rank: premiumPeriods.tierRank,
      startsAt: premiumPeriods.startsAt,
      endsAt: endOf(premiumPeriods).mapWith(premiumPeriods.endsAt),
    })
    .from(premiumPeriods)
    .where(and(eq(premiumPeriods.studentId, studentId), gt(endOf(premiumPeriods), at)))
    .orderBy(asc(premiumPeriods.startsAt), asc(premiumPeriods.tierRank));
  return rows.map((row) => ({ ...row, rank: rankOf(row.rank) }));
}

export type NewPeriod = {
  readonly studentId: string;
  readonly tierRank: PaidRank;
  readonly startsAt: Date;
  readonly endsAt: Date;
  readonly createdBy: string;
  readonly requestId?: string;
  readonly note?: string;
};

export async function writePeriod(db: Executor, period: NewPeriod): Promise<void> {
  await db.insert(premiumPeriods).values(period);
}

/** End these periods now, with a reason; one that has not begun then never covers a moment. */
export async function endPeriodsNow(
  db: Executor,
  ids: readonly string[],
  ended: { readonly at: Date; readonly reason: string },
): Promise<void> {
  if (ids.length === 0) return;
  await db
    .update(premiumPeriods)
    .set({ endedEarlyAt: ended.at, endedEarlyReason: ended.reason })
    .where(and(inArray(premiumPeriods.id, ids), isNull(premiumPeriods.endedEarlyAt)));
}

/** End the Student's running Trial now (story 162): the Tier they paid for takes over. */
export async function endTrialNow(
  db: Executor,
  studentId: string,
  ended: { readonly at: Date; readonly reason: string },
): Promise<void> {
  await db
    .update(trials)
    .set({ endedEarlyAt: ended.at, endedEarlyReason: ended.reason })
    .where(
      and(
        eq(trials.studentId, studentId),
        lte(trials.startsAt, ended.at),
        gt(trials.endsAt, ended.at),
        isNull(trials.endedEarlyAt),
      ),
    );
}

/** Move a period's end (story 186); the Student is told again before the new end (ticket 39). */
export async function moveEnd(db: Executor, periodId: string, endsAt: Date): Promise<void> {
  await db
    .update(premiumPeriods)
    .set({ endsAt, reminderSentAt: null })
    .where(eq(premiumPeriods.id, periodId));
}

/** One of a Student's Premium Periods, for the admin pages (story 184). */
export type StudentPeriod = {
  readonly id: string;
  readonly tierRank: PaidRank;
  readonly startsAt: Date;
  /** When it stops covering: its end, or when it was ended early. */
  readonly endsAt: Date;
  readonly createdBy: string;
  readonly requestId: string | null;
  readonly note: string | null;
  readonly endedEarlyReason: string | null;
};

/** A Student's Premium Periods, the latest start first. */
export async function studentPeriods(
  db: Executor,
  studentId: string,
): Promise<readonly StudentPeriod[]> {
  if (!idSchema.safeParse(studentId).success) return [];
  const rows = await db
    .select({
      period: premiumPeriods,
      endsAt: endOf(premiumPeriods).mapWith(premiumPeriods.endsAt),
    })
    .from(premiumPeriods)
    .where(eq(premiumPeriods.studentId, studentId))
    .orderBy(desc(premiumPeriods.startsAt), desc(premiumPeriods.createdAt));
  return rows.map(({ period, endsAt }) => ({
    id: period.id,
    tierRank: rankOf(period.tierRank),
    startsAt: period.startsAt,
    endsAt,
    createdBy: period.createdBy,
    requestId: period.requestId,
    note: period.note,
    endedEarlyReason: period.endedEarlyReason,
  }));
}
