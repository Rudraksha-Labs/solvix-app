import { and, eq, gt, inArray, isNotNull, isNull, lte, sql } from "drizzle-orm";
import { z } from "zod";

import type { Executor, Transaction } from "@/lib/db";
import { TRIAL_DAYS_MAX } from "@/lib/forms/settings";

import { tierAt, type PaidRank } from "./standing";
import { premiumPeriods, trials } from "./tables";

/**
 * The Trial an approved Consultancy Link gives (stories 26, 29, 31 and 58; spec, Tiers, Premium
 * and the Trial). Only a Student on Basic who has never had one gets it; it runs from the moment
 * of approval for the Trial's days, and the Tier is read from its dates, so nothing has to run
 * for the Student to be on Basic when it ends. Its end is told once (the daily job) and shown on
 * Home once (until seen).
 */

const DAY_MS = 24 * 60 * 60 * 1000;
const idSchema = z.uuid();

export type TrialEligibility =
  { readonly eligible: true } | { readonly eligible: false; readonly why: "paying" | "had" };

const HAD = { eligible: false, why: "had" } as const;

async function hasHadTrial(db: Executor, studentId: string): Promise<boolean> {
  const [row] = await db
    .select({ id: trials.id })
    .from(trials)
    .where(eq(trials.studentId, studentId))
    .limit(1);
  return row !== undefined;
}

/** May this Student be given a Trial now (story 31): on Basic, and never had one. */
export async function trialEligibility(
  db: Executor,
  studentId: string,
  at: Date,
): Promise<TrialEligibility> {
  if (!idSchema.safeParse(studentId).success) return HAD;
  if (await hasHadTrial(db, studentId)) return HAD;
  const standing = await tierAt(db, studentId, at);
  return standing.rank !== 0 && !standing.trial
    ? { eligible: false, why: "paying" }
    : { eligible: true };
}

const startSchema = z.strictObject({
  studentId: z.uuid(),
  tierRank: z.union([z.literal(1), z.literal(2)]),
  days: z.int().min(1).max(TRIAL_DAYS_MAX),
  at: z.date(),
  consultancyLinkId: z.uuid(),
});

export type StartTrialInput = {
  readonly studentId: string;
  /** The Trial's Tier by rank, from Settings (1 or 2). */
  readonly tierRank: number;
  readonly days: number;
  readonly at: Date;
  readonly consultancyLinkId: string;
};

export type StartTrialResult =
  | { readonly ok: true; readonly startsAt: Date; readonly endsAt: Date }
  | { readonly ok: false; readonly why: "paying" | "had" | "invalid" };

/**
 * Start a Trial now, inside the transaction that approves the Consultancy Link (story 26): none
 * for a Student who pays or has had one. A second Trial is refused by the database too.
 */
export async function startTrial(
  tx: Transaction,
  input: StartTrialInput,
): Promise<StartTrialResult> {
  const checked = startSchema.safeParse(input);
  if (!checked.success) return { ok: false, why: "invalid" };
  const trial = checked.data;
  const eligibility = await trialEligibility(tx, trial.studentId, trial.at);
  if (!eligibility.eligible) return { ok: false, why: eligibility.why };
  const endsAt = new Date(trial.at.getTime() + trial.days * DAY_MS);
  await tx.insert(trials).values({
    studentId: trial.studentId,
    tierRank: trial.tierRank,
    startsAt: trial.at,
    endsAt,
    consultancyLinkId: trial.consultancyLinkId,
  });
  return { ok: true, startsAt: trial.at, endsAt };
}

/** A Student's one Trial as it stands at a moment. */
export type StudentTrial = {
  readonly tierRank: PaidRank;
  readonly startsAt: Date;
  /** When it stops covering: its end, or when it was ended early. */
  readonly endsAt: Date;
  /** Its length as given, in whole days. */
  readonly days: number;
  readonly state: "running" | "ended";
  /** It ran out by itself, the Student is on Basic, and has not yet seen the line saying so. */
  readonly endNewsDue: boolean;
};

type TrialRow = typeof trials.$inferSelect;

function shownTrial(row: TrialRow, at: Date, paying: boolean): StudentTrial {
  const endsAt =
    row.endedEarlyAt !== null && row.endedEarlyAt < row.endsAt ? row.endedEarlyAt : row.endsAt;
  const ended = endsAt <= at;
  return {
    tierRank: row.tierRank === 2 ? 2 : 1,
    startsAt: row.startsAt,
    endsAt,
    days: Math.round((row.endsAt.getTime() - row.startsAt.getTime()) / DAY_MS),
    state: ended ? "ended" : "running",
    endNewsDue: ended && row.endedEarlyAt === null && row.endSeenAt === null && !paying,
  };
}

/** A Student's Trial at a moment (Home and Settings), or null when they have never had one. */
export async function studentTrial(
  db: Executor,
  studentId: string,
  at: Date,
): Promise<StudentTrial | null> {
  if (!idSchema.safeParse(studentId).success) return null;
  const [row] = await db.select().from(trials).where(eq(trials.studentId, studentId));
  if (row === undefined) return null;
  const standing = await tierAt(db, studentId, at);
  return shownTrial(row, at, standing.rank !== 0 && !standing.trial);
}

/** Record that the Student saw the line saying their Trial ended; false when nothing was due. */
export async function recordTrialEndSeen(
  db: Executor,
  studentId: string,
  at: Date,
): Promise<boolean> {
  if (!idSchema.safeParse(studentId).success) return false;
  const rows = await db
    .update(trials)
    .set({ endSeenAt: at })
    .where(and(eq(trials.studentId, studentId), isNull(trials.endSeenAt), lte(trials.endsAt, at)))
    .returning({ id: trials.id });
  return rows.length > 0;
}

/** A Trial that has run out, for the daily job to tell its Student once. */
export type EndedTrial = {
  readonly trialId: string;
  readonly studentId: string;
  readonly tierRank: PaidRank;
  readonly days: number;
};

/**
 * Mark every Trial that has run out by itself and was not yet told, and answer them, so the
 * daily job tells each Student once. A Trial ended early (Premium was turned on) is marked too,
 * but not answered: there is nothing to tell.
 */
export async function noticeEndedTrials(db: Executor, at: Date): Promise<readonly EndedTrial[]> {
  const rows = await db
    .update(trials)
    .set({ endNoticedAt: at })
    .where(and(isNull(trials.endNoticedAt), lte(trials.endsAt, at)))
    .returning();
  return rows
    .filter((row) => row.endedEarlyAt === null)
    .map((row) => ({
      trialId: row.id,
      studentId: row.studentId,
      tierRank: row.tierRank === 2 ? 2 : 1,
      days: Math.round((row.endsAt.getTime() - row.startsAt.getTime()) / DAY_MS),
    }));
}

/** The Trials that came from these Consultancy Links (the decided links' outcome, story 202). */
export async function trialsFromLinks(
  db: Executor,
  linkIds: readonly string[],
): Promise<ReadonlyMap<string, Pick<StudentTrial, "tierRank" | "startsAt" | "endsAt">>> {
  const valid = linkIds.filter((id) => idSchema.safeParse(id).success);
  if (valid.length === 0) return new Map();
  const rows = await db
    .select()
    .from(trials)
    .where(and(inArray(trials.consultancyLinkId, valid), isNotNull(trials.consultancyLinkId)));
  return new Map(
    rows.map((row) => [
      row.consultancyLinkId ?? "",
      { tierRank: row.tierRank === 2 ? 2 : 1, startsAt: row.startsAt, endsAt: row.endsAt },
    ]),
  );
}

function coveringNow(table: typeof premiumPeriods | typeof trials, ids: string[], at: Date) {
  const end = sql`least(${table.endsAt}, coalesce(${table.endedEarlyAt}, ${table.endsAt}))`;
  return and(inArray(table.studentId, ids), lte(table.startsAt, at), gt(end, at));
}

/** Who among these Students is paying, and who is on a Trial (and not paying), at a moment. */
export async function standingsOf(
  db: Executor,
  studentIds: readonly string[],
  at: Date,
): Promise<{ readonly onTrial: ReadonlySet<string>; readonly paying: ReadonlySet<string> }> {
  const valid = studentIds.filter((id) => idSchema.safeParse(id).success);
  if (valid.length === 0) return { onTrial: new Set(), paying: new Set() };
  const [payers, triers] = await Promise.all([
    db
      .select({ id: premiumPeriods.studentId })
      .from(premiumPeriods)
      .where(coveringNow(premiumPeriods, valid, at)),
    db
      .select({ id: trials.studentId })
      .from(trials)
      .where(coveringNow(trials, valid, at)),
  ]);
  const paying = new Set(payers.map((row) => row.id));
  return { paying, onTrial: new Set(triers.map((row) => row.id).filter((id) => !paying.has(id))) };
}
