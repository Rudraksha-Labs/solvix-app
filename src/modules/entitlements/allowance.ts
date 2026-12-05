import type { MockKind, TierRank, TiersSetting } from "@/lib/forms/settings";

/**
 * One kind of mock in a Student's Monthly Allowance this month (stories 52 to 57): the Tier's
 * allowance plus the extra mocks an Admin gave, how many were started, and what is left, never
 * below nought. Always whole numbers; nothing is unlimited (decision 114). When there are none
 * at all, the first Tier whose allowance includes the kind ("Comes with Plus"), if any.
 */
export type AllowanceLine = {
  readonly kind: MockKind;
  readonly total: number;
  readonly used: number;
  readonly left: number;
  /** Extra mocks an Admin gave for this month, included in the total (ticket 40). */
  readonly extra: number;
  readonly comesWith: string | null;
};

export type AllowanceInput = {
  readonly tiers: TiersSetting;
  readonly rank: TierRank;
  readonly kind: MockKind;
  readonly extra: number;
  readonly used: number;
};

/** The allowance arithmetic (spec, Testing Decisions: pure logic). */
export function allowanceLine({ tiers, rank, kind, extra, used }: AllowanceInput): AllowanceLine {
  const total = tiers[rank].allowance[kind] + extra;
  const includes = tiers.find((tier) => tier.allowance[kind] > 0);
  return {
    kind,
    total,
    used,
    left: Math.max(0, total - used),
    extra,
    comesWith: total === 0 && includes !== undefined ? includes.name : null,
  };
}
