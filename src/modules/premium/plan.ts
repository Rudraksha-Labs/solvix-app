import type { RequestKind } from "@/lib/forms/premium";
import { addNepalMonths } from "@/lib/time";

import type { PaidRank } from "./standing";

/**
 * What approving a Premium Request gives (ticket 38; stories 160 to 162 and 205; spec, Tiers,
 * Premium and the Trial; decision 73). Pure, so the rules are tested on their own:
 * - a new request starts now, for the Tier and the length the Admin approves (the Tier asked and
 *   the default length from Settings unless changed);
 * - a renewal starts when the Student's Premium (the last of their periods) ends, or now when it
 *   ran out while the request waited;
 * - an upgrade ends the lower paid Tier's period now and gives the higher Tier from now to the
 *   same end date; the Tier and the length are fixed, whatever was chosen.
 */

/** A Premium Period that covers now or later and was not ended early, by its start. */
export type LivePeriod = {
  readonly id: string;
  readonly rank: PaidRank;
  readonly startsAt: Date;
  readonly endsAt: Date;
};

export type ApprovalInput = {
  readonly kind: RequestKind;
  readonly askedRank: PaidRank;
  readonly chosen: {
    readonly tierRank?: PaidRank | undefined;
    readonly months?: number | undefined;
  };
  readonly defaultMonths: number;
  /** The Student's live Premium Periods, earliest start first. */
  readonly chain: readonly LivePeriod[];
  readonly at: Date;
};

export type ApprovalPlan =
  | {
      readonly ok: true;
      readonly tierRank: PaidRank;
      readonly startsAt: Date;
      readonly endsAt: Date;
      /** The period to end now (an upgrade's lower Tier), or null. */
      readonly endNow: string | null;
    }
  | { readonly ok: false; readonly reason: "changed" };

/** The period covering a moment: of those begun, the latest (as `tierAt` reads it). */
export function coveringOf(chain: readonly LivePeriod[], at: Date): LivePeriod | undefined {
  return chain.filter((period) => period.startsAt <= at && period.endsAt > at).at(-1);
}

/** When the Student's Premium ends: the last end of their live periods, or null. */
export function chainEnd(chain: readonly LivePeriod[]): Date | null {
  const ends = chain.map((period) => period.endsAt.getTime());
  return ends.length === 0 ? null : new Date(Math.max(...ends));
}

function upgradePlan(input: ApprovalInput): ApprovalPlan {
  const lower = coveringOf(input.chain, input.at);
  if (lower?.rank !== 1) return { ok: false, reason: "changed" };
  return { ok: true, tierRank: 2, startsAt: input.at, endsAt: lower.endsAt, endNow: lower.id };
}

export function planApproval(input: ApprovalInput): ApprovalPlan {
  if (input.kind === "upgrade") return upgradePlan(input);
  const after = input.kind === "renewal" ? chainEnd(input.chain) : null;
  const startsAt = after !== null && after > input.at ? after : input.at;
  const months = input.chosen.months ?? input.defaultMonths;
  return {
    ok: true,
    tierRank: input.chosen.tierRank ?? input.askedRank,
    startsAt,
    endsAt: addNepalMonths(startsAt, months),
    endNow: null,
  };
}
