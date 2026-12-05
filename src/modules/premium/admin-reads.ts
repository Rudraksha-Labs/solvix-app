import { asc, desc, eq, inArray } from "drizzle-orm";

import type { Executor } from "@/lib/db";
import type { RequestKind } from "@/lib/forms/premium";
import { readSetting } from "@/modules/settings";

import { idSchema, liveChain } from "./periods";
import { planApproval, type ApprovalPlan } from "./plan";
import { endOf, type PaidRank } from "./standing";
import { premiumPeriods, premiumRequests } from "./tables";

/**
 * Premium Requests as the Admin's page reads them (ticket 38; stories 203 to 207): the waiting
 * ones oldest first and their count for the menu, one waiting request with what approving it
 * would give, and the decided ones newest first with who decided and the Premium Period given.
 */

const rankOf = (value: number): PaidRank => (value === 2 ? 2 : 1);

/** A request waiting for an Admin (story 203). */
export type WaitingRequest = {
  readonly id: string;
  readonly studentId: string;
  readonly kind: RequestKind;
  readonly tierRank: PaidRank;
  readonly amount: number | null;
  readonly note: string | null;
  readonly sentAt: Date;
  /** The proof of payment, a private file kept by Files. */
  readonly proofFileId: string;
};

type RequestRow = typeof premiumRequests.$inferSelect;

function waitingOf(row: RequestRow): WaitingRequest {
  return {
    id: row.id,
    studentId: row.studentId,
    kind: row.kind,
    tierRank: rankOf(row.tierRank),
    amount: row.amount,
    note: row.note,
    sentAt: row.sentAt,
    proofFileId: row.proofFileId,
  };
}

/** Every waiting request, oldest first (story 203). */
export async function waitingRequests(db: Executor): Promise<readonly WaitingRequest[]> {
  const rows = await db
    .select()
    .from(premiumRequests)
    .where(eq(premiumRequests.state, "waiting"))
    .orderBy(asc(premiumRequests.sentAt), asc(premiumRequests.id));
  return rows.map(waitingOf);
}

/** How many requests wait, for the admin menu (story 203). */
export async function waitingRequestCount(db: Executor): Promise<number> {
  return db.$count(premiumRequests, eq(premiumRequests.state, "waiting"));
}

/** What approving a waiting request now would give, with the default length (story 205). */
export type ApprovalPreview = {
  readonly defaultMonths: number;
  readonly plan: ApprovalPlan;
};

export async function approvalPreview(
  db: Executor,
  request: WaitingRequest,
  at: Date,
): Promise<ApprovalPreview> {
  const [premium, chain] = await Promise.all([
    readSetting(db, "premium"),
    liveChain(db, request.studentId, at),
  ]);
  const input = { kind: request.kind, askedRank: request.tierRank, chosen: {}, chain, at };
  const plan = planApproval({ ...input, defaultMonths: premium.defaultPeriodMonths });
  return { defaultMonths: premium.defaultPeriodMonths, plan };
}

/** A decided request (story 207). */
export type DecidedRequest = {
  readonly id: string;
  readonly studentId: string;
  readonly kind: RequestKind;
  /** The Tier approved, or asked for when refused. */
  readonly tierRank: PaidRank;
  readonly state: "approved" | "rejected";
  readonly decidedBy: string | null;
  readonly decidedAt: Date | null;
  readonly reason: string | null;
  /** The Premium Period an approval gave. */
  readonly period: { readonly startsAt: Date; readonly endsAt: Date } | null;
};

const DECIDED_SHOWN = 100;

/** The latest decided requests, newest decision first (story 207). */
export async function decidedRequests(db: Executor): Promise<readonly DecidedRequest[]> {
  const rows = await db
    .select({
      request: premiumRequests,
      rank: premiumPeriods.tierRank,
      startsAt: premiumPeriods.startsAt,
      endsAt: endOf(premiumPeriods).mapWith(premiumPeriods.endsAt),
    })
    .from(premiumRequests)
    .leftJoin(premiumPeriods, eq(premiumPeriods.requestId, premiumRequests.id))
    .where(inArray(premiumRequests.state, ["approved", "rejected"]))
    .orderBy(desc(premiumRequests.decidedAt), desc(premiumRequests.id))
    .limit(DECIDED_SHOWN);
  return rows.map(({ request, rank, startsAt, endsAt }) => ({
    id: request.id,
    studentId: request.studentId,
    kind: request.kind,
    tierRank: rankOf(rank ?? request.tierRank),
    state: request.state === "approved" ? "approved" : "rejected",
    decidedBy: request.decidedBy,
    decidedAt: request.decidedAt,
    reason: request.reason,
    period: startsAt === null ? null : { startsAt, endsAt },
  }));
}

/** One waiting request, or null when it is not waiting or not one (story 204). */
export async function waitingRequest(
  db: Executor,
  requestId: string,
): Promise<WaitingRequest | null> {
  if (!idSchema.safeParse(requestId).success) return null;
  const [row] = await db.select().from(premiumRequests).where(eq(premiumRequests.id, requestId));
  return row?.state === "waiting" ? waitingOf(row) : null;
}
