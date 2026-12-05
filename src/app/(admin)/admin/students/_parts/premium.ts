import "server-only";

import type { Executor } from "@/lib/db";
import { adminNamesByIds, type StudentSummary } from "@/modules/accounts";
import { studentTier, tierNames } from "@/modules/entitlements";
import { premiumCover, studentPeriods, type PaidRank } from "@/modules/premium";
import { readSetting } from "@/modules/settings";

/**
 * A Student's Premium as an Admin sees it (ticket 38; stories 184 to 186), put together from the
 * modules that own it: the Tier now and the Tiers' names from Entitlements, the periods and what
 * covers now from Premium, the default length from Settings, the Admins' names from Accounts.
 */

export type PeriodRow = {
  readonly id: string;
  readonly tier: { readonly name: string; readonly rank: PaidRank };
  readonly startsAt: Date;
  readonly endsAt: Date;
  readonly by: string;
  readonly note: string;
};

export type StudentPremium = {
  readonly studentId: string;
  readonly name: string;
  readonly tierNow: { readonly name: string; readonly rank: 0 | 1 | 2; readonly trial: boolean };
  /** The paid period covering now, or null (a Trial is not a Premium Period). */
  readonly paying: { readonly startsAt: Date; readonly endsAt: Date } | null;
  readonly periods: readonly PeriodRow[];
  readonly tiers: readonly { readonly rank: PaidRank; readonly name: string }[];
  readonly defaultMonths: number;
  /** The free Tier's name, from Settings. */
  readonly freeTier: string;
};

function noteOf(period: {
  note: string | null;
  requestId: string | null;
  endedEarlyReason: string | null;
}) {
  const made = period.note ?? (period.requestId === null ? "" : "Approved Premium Request");
  return period.endedEarlyReason === null
    ? made
    : `${made}. Ended early: ${period.endedEarlyReason}`;
}

async function periodRows(
  db: Executor,
  studentId: string,
  names: readonly [string, string, string],
): Promise<readonly PeriodRow[]> {
  const periods = await studentPeriods(db, studentId);
  const admins = await adminNamesByIds(
    db,
    periods.map((period) => period.createdBy),
  );
  return periods.map((period) => ({
    id: period.id,
    tier: { name: names[period.tierRank], rank: period.tierRank },
    startsAt: period.startsAt,
    endsAt: period.endsAt,
    by: admins.get(period.createdBy) ?? "An Admin",
    note: noteOf(period),
  }));
}

export async function studentPremium(
  db: Executor,
  student: StudentSummary,
  now: Date,
): Promise<StudentPremium> {
  const [tier, cover, names, premium] = await Promise.all([
    studentTier(db, student.id, now),
    premiumCover(db, student.id, now),
    tierNames(db),
    readSetting(db, "premium"),
  ]);
  return {
    studentId: student.id,
    name: student.name,
    tierNow: { name: tier.name, rank: tier.rank, trial: tier.trial },
    paying:
      cover === null || cover.trial ? null : { startsAt: cover.startsAt, endsAt: cover.endsAt },
    periods: await periodRows(db, student.id, names),
    tiers: [
      { rank: 1, name: names[1] },
      { rank: 2, name: names[2] },
    ],
    defaultMonths: premium.defaultPeriodMonths,
    freeTier: names[0],
  };
}
