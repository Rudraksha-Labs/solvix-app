import { and, desc, eq, inArray, isNull, lte } from "drizzle-orm";

import type { Executor } from "@/lib/db";
import type { RequestKind } from "@/lib/forms/premium";

import { idSchema } from "./periods";
import { endOf, type PaidRank } from "./standing";
import { premiumPeriods, premiumRequests } from "./tables";

/**
 * The banner for a decided Premium Request (ticket 38; story 51; spec, Notifications): shown on
 * the first Student page loaded after the decision, and recorded as seen when shown, so it is
 * never shown again. A waiting request is never a banner. The notification stays in the list.
 */

export type RequestBanner = {
  readonly requestId: string;
  readonly state: "approved" | "rejected";
  readonly kind: RequestKind;
  /** The Tier approved (from its Premium Period), or the Tier asked for when refused. */
  readonly tierRank: PaidRank;
  /** When the Premium Period it started ends; null when refused. */
  readonly endsAt: Date | null;
};

const DECIDED = ["approved", "rejected"] as const;

/** The Student's latest decided request whose banner they have not seen, or null. */
export async function requestBanner(
  db: Executor,
  studentId: string,
): Promise<RequestBanner | null> {
  if (!idSchema.safeParse(studentId).success) return null;
  const [row] = await db
    .select({
      request: premiumRequests,
      periodRank: premiumPeriods.tierRank,
      endsAt: endOf(premiumPeriods).mapWith(premiumPeriods.endsAt),
    })
    .from(premiumRequests)
    .leftJoin(premiumPeriods, eq(premiumPeriods.requestId, premiumRequests.id))
    .where(
      and(
        eq(premiumRequests.studentId, studentId),
        inArray(premiumRequests.state, DECIDED),
        isNull(premiumRequests.bannerSeenAt),
      ),
    )
    .orderBy(desc(premiumRequests.decidedAt))
    .limit(1);
  if (row === undefined) return null;
  const { request } = row;
  return {
    requestId: request.id,
    state: request.state === "approved" ? "approved" : "rejected",
    kind: request.kind,
    tierRank: (row.periodRank ?? request.tierRank) === 2 ? 2 : 1,
    endsAt: request.state === "approved" ? row.endsAt : null,
  };
}

/**
 * Record that the Student has seen the banner of this request, and of any decided before it;
 * false when it is not theirs, not decided, or seen already.
 */
export async function recordBannerSeen(
  db: Executor,
  input: { readonly studentId: string; readonly requestId: string; readonly at: Date },
): Promise<boolean> {
  if (!idSchema.safeParse(input.studentId).success || !idSchema.safeParse(input.requestId).success)
    return false;
  const [shown] = await db
    .select({ decidedAt: premiumRequests.decidedAt })
    .from(premiumRequests)
    .where(
      and(
        eq(premiumRequests.id, input.requestId),
        eq(premiumRequests.studentId, input.studentId),
        inArray(premiumRequests.state, DECIDED),
        isNull(premiumRequests.bannerSeenAt),
      ),
    );
  if (shown === undefined || shown.decidedAt === null) return false;
  await db
    .update(premiumRequests)
    .set({ bannerSeenAt: input.at })
    .where(
      and(
        eq(premiumRequests.studentId, input.studentId),
        inArray(premiumRequests.state, DECIDED),
        isNull(premiumRequests.bannerSeenAt),
        lte(premiumRequests.decidedAt, shown.decidedAt),
      ),
    );
  return true;
}
