import { and, desc, eq, gte, isNull, ne } from "drizzle-orm";

import type { Executor } from "@/lib/db";

import { covering, endOf, type PaidRank } from "./standing";
import { premiumPeriods, trials } from "./tables";

/**
 * What covers a Student at a moment, for the Tiers page's countdown and offers (ticket 37;
 * stories 28 and 152 to 154): the Premium Period covering it (the latest begun), else the Trial,
 * with its start and end, and whether a later Premium Period already follows (a renewal), so
 * "Renew" is not offered twice. Null on the free Tier. The same order as `tierAt`.
 */
export type PremiumCover = {
  readonly rank: PaidRank;
  readonly trial: boolean;
  readonly startsAt: Date;
  /** When it stops covering: its end, or when it was ended early. */
  readonly endsAt: Date;
  readonly renewed: boolean;
};

const rankOf = (value: number): PaidRank => (value === 2 ? 2 : 1);

async function coveringPeriod(db: Executor, studentId: string, at: Date) {
  const [row] = await db
    .select({
      id: premiumPeriods.id,
      rank: premiumPeriods.tierRank,
      startsAt: premiumPeriods.startsAt,
      endsAt: endOf(premiumPeriods).mapWith(premiumPeriods.endsAt),
    })
    .from(premiumPeriods)
    .where(covering(premiumPeriods, studentId, at))
    .orderBy(desc(premiumPeriods.startsAt), desc(premiumPeriods.tierRank))
    .limit(1);
  return row ?? null;
}

/** A Premium Period of the Student's, not ended early, starting when this one ends or later. */
async function followed(db: Executor, studentId: string, period: { id: string; endsAt: Date }) {
  const [row] = await db
    .select({ id: premiumPeriods.id })
    .from(premiumPeriods)
    .where(
      and(
        eq(premiumPeriods.studentId, studentId),
        ne(premiumPeriods.id, period.id),
        gte(premiumPeriods.startsAt, period.endsAt),
        isNull(premiumPeriods.endedEarlyAt),
      ),
    )
    .limit(1);
  return row !== undefined;
}

async function coveringTrial(db: Executor, studentId: string, at: Date) {
  const [row] = await db
    .select({
      rank: trials.tierRank,
      startsAt: trials.startsAt,
      endsAt: endOf(trials).mapWith(trials.endsAt),
    })
    .from(trials)
    .where(covering(trials, studentId, at))
    .limit(1);
  return row ?? null;
}

export async function premiumCover(
  db: Executor,
  studentId: string,
  at: Date,
): Promise<PremiumCover | null> {
  const period = await coveringPeriod(db, studentId, at);
  if (period !== null)
    return {
      ...{ rank: rankOf(period.rank), trial: false },
      ...{ startsAt: period.startsAt, endsAt: period.endsAt },
      renewed: await followed(db, studentId, period),
    };
  const trial = await coveringTrial(db, studentId, at);
  if (trial === null) return null;
  return {
    ...{ rank: rankOf(trial.rank), trial: true },
    ...{ startsAt: trial.startsAt, endsAt: trial.endsAt, renewed: false },
  };
}
