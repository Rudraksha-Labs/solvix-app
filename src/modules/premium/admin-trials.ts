import { and, desc, eq, gt, isNull, lte, sql, type SQL } from "drizzle-orm";
import { z } from "zod";

import { recordAdminAction } from "@/lib/admin-actions";
import { isUniqueViolation, type Executor, type Transaction } from "@/lib/db";
import { DECISION_REASON_MAX } from "@/lib/forms/premium";
import { TRIAL_DAYS_MAX } from "@/lib/forms/settings";
import { dateWords } from "@/lib/time";
import { notify } from "@/modules/notifications";

import type { PremiumAdminDeps } from "./decide";
import { idSchema, rankSchema } from "./periods";
import { endOf, type PaidRank } from "./standing";
import { premiumPeriods, trials } from "./tables";
import { trialEligibility } from "./trials";

/**
 * An Admin changing a Student's Trial (ticket 40; story 187): ending a running Trial today, or
 * starting one by hand for a Student who never had one (the caller checks that the Student is
 * linked to a Consultancy), each with a reason, in one transaction with its Admin action line on
 * the Student and the Student's notification. And every Student's cover at once, for the list.
 */

type Refused<R extends string> = { readonly ok: false; readonly reason: R };
type Change = {
  readonly studentId: string;
  readonly adminId: string;
  readonly at: Date;
  readonly reason: string;
};

export type EndTrialResult =
  { readonly ok: true; readonly freeTier: string } | Refused<"invalid" | "none">;

export type StartTrialByHandInput = Change & {
  /** The Trial's Tier by rank and its days, from Settings (Entitlements' trialTerms). */
  readonly tierRank: number;
  readonly days: number;
};

export type StartTrialByHandResult =
  | { readonly ok: true; readonly tierName: string; readonly endsAt: Date }
  | Refused<"invalid" | "paying" | "had">;

const DAY_MS = 24 * 60 * 60 * 1000;
const INVALID = { ok: false, reason: "invalid" } as const;
const words = z.string().trim().min(1).max(DECISION_REASON_MAX);
const changeShape = { studentId: idSchema, adminId: idSchema, at: z.date(), reason: words };
const endSchema = z.strictObject(changeShape);
const startSchema = z.strictObject({
  ...changeShape,
  tierRank: rankSchema,
  days: z.int().min(1).max(TRIAL_DAYS_MAX),
});

type News = { readonly title: string; readonly text: string; readonly link: string };

async function recordChange(tx: Transaction, change: Change, what: string, news: News) {
  await recordAdminAction(tx, {
    adminId: change.adminId,
    subject: "student",
    subjectId: change.studentId,
    what,
    reason: change.reason,
    at: change.at,
  });
  await notify(tx, change.studentId, { kind: "trial", ...news }, change.at);
}

function runningTrial(studentId: string, at: Date): SQL | undefined {
  return and(
    eq(trials.studentId, studentId),
    lte(trials.startsAt, at),
    gt(trials.endsAt, at),
    isNull(trials.endedEarlyAt),
  );
}

/** End the Student's running Trial now (story 187); they are on the free Tier at once. */
export async function endTrialEarly(
  deps: PremiumAdminDeps,
  input: Change,
): Promise<EndTrialResult> {
  const checked = endSchema.safeParse(input);
  if (!checked.success) return INVALID;
  const end = checked.data;
  const names = await deps.tierNames();
  return deps.db.transaction(async (tx) => {
    const [ended] = await tx
      .update(trials)
      .set({ endedEarlyAt: end.at, endedEarlyReason: end.reason })
      .where(runningTrial(end.studentId, end.at))
      .returning({ tierRank: trials.tierRank });
    if (ended === undefined) return { ok: false, reason: "none" } as const;
    await recordChange(tx, end, `Ended the ${names[ended.tierRank === 2 ? 2 : 1]} Trial early`, {
      title: "Your Trial has ended",
      text: `An Admin ended your Trial today. You are on ${names[0]} now; your Results are kept.`,
      link: "/tiers",
    });
    return { ok: true, freeTier: names[0] } as const;
  });
}

async function writeTrial(tx: Transaction, trial: z.output<typeof startSchema>, endsAt: Date) {
  await tx.insert(trials).values({
    studentId: trial.studentId,
    tierRank: trial.tierRank,
    startsAt: trial.at,
    endsAt,
    startedBy: trial.adminId,
    reason: trial.reason,
  });
}

/**
 * Start a Trial by hand now (story 187), for the Trial's days, for a Student who is not paying
 * and never had one. Two Admins at once give one Trial: the database refuses a second.
 */
export async function startTrialByHand(
  deps: PremiumAdminDeps,
  input: StartTrialByHandInput,
): Promise<StartTrialByHandResult> {
  const checked = startSchema.safeParse(input);
  if (!checked.success) return INVALID;
  const trial = checked.data;
  const tierName = (await deps.tierNames())[trial.tierRank];
  const endsAt = new Date(trial.at.getTime() + trial.days * DAY_MS);
  try {
    return await deps.db.transaction(async (tx): Promise<StartTrialByHandResult> => {
      const eligibility = await trialEligibility(tx, trial.studentId, trial.at);
      if (!eligibility.eligible) return { ok: false, reason: eligibility.why };
      await writeTrial(tx, trial, endsAt);
      await recordChange(
        tx,
        trial,
        `Started a ${String(trial.days)}-day ${tierName} Trial by hand`,
        {
          title: `Your ${String(trial.days)}-day ${tierName} Trial has started`,
          text: `An Admin started a ${tierName} Trial for you. It ends on ${dateWords(endsAt)}.`,
          link: "/",
        },
      );
      return { ok: true, tierName, endsAt };
    });
  } catch (error) {
    if (isUniqueViolation(error)) return { ok: false, reason: "had" };
    throw error;
  }
}

/** What covers a Student now, for the Students list: a Premium Period first, then a Trial. */
export type Cover = { readonly rank: PaidRank; readonly trial: boolean; readonly endsAt: Date };

function coveringAll(table: typeof premiumPeriods | typeof trials, ids: string[] | null, at: Date) {
  return and(
    ids === null ? undefined : sql`${table.studentId} = any(${sql.param(ids)}::uuid[])`,
    lte(table.startsAt, at),
    gt(endOf(table), at),
  );
}

async function coverRows(db: Executor, ids: string[] | null, at: Date) {
  const fields = (table: typeof premiumPeriods | typeof trials) => ({
    studentId: table.studentId,
    rank: table.tierRank,
    endsAt: endOf(table).mapWith(table.endsAt),
  });
  return Promise.all([
    db
      .select(fields(premiumPeriods))
      .from(premiumPeriods)
      .where(coveringAll(premiumPeriods, ids, at))
      .orderBy(desc(premiumPeriods.startsAt), desc(premiumPeriods.tierRank)),
    db
      .select(fields(trials))
      .from(trials)
      .where(coveringAll(trials, ids, at)),
  ]);
}

/**
 * What covers each of these Students at a moment (or every Student, for the filters), in the
 * same order as `tierAt`: the latest begun Premium Period, else the Trial. A Student on the free
 * Tier is absent.
 */
export async function coversOf(
  db: Executor,
  studentIds: readonly string[] | null,
  at: Date,
): Promise<ReadonlyMap<string, Cover>> {
  const ids = studentIds?.filter((id) => idSchema.safeParse(id).success) ?? null;
  if (ids?.length === 0) return new Map();
  const [periods, trialRows] = await coverRows(db, ids, at);
  const entry =
    (trial: boolean) =>
    (row: { studentId: string; rank: number; endsAt: Date }): [string, Cover] => [
      row.studentId,
      { rank: row.rank === 2 ? 2 : 1, trial, endsAt: row.endsAt },
    ];
  // A Premium Period wins over a Trial, and the latest begun period over an earlier one.
  return new Map([...trialRows.map(entry(true)), ...periods.toReversed().map(entry(false))]);
}

/** How many Students are paying now and how many are on a Trial, for the admin Overview (story 180). */
export async function coverCounts(
  db: Executor,
  at: Date,
): Promise<{ readonly premium: number; readonly trial: number }> {
  const covers = [...(await coversOf(db, null, at)).values()];
  const trial = covers.filter((cover) => cover.trial).length;
  return { premium: covers.length - trial, trial };
}
