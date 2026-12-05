import type { Executor } from "@/lib/db";
import type { TierSetting } from "@/lib/forms/settings";
import type { PaidRank } from "@/modules/premium";

import { rulesAt } from "./tier";
import { tierGives } from "./trial";

/**
 * What Home shows about the Tiers (ticket 33; stories 37 and 39; ADR 0003): whether the Tier the
 * Student is on now gives a Band Score, the first Tier that does, and what each Tier above theirs
 * adds, with its name and price, all read from Settings on every call.
 */
export type TierAbove = {
  readonly name: string;
  readonly rank: PaidRank;
  /** Whole rupees, or null when the Admin has not set one. */
  readonly price: number | null;
  /** What the Tier gives, in words (tierGives). */
  readonly gives: readonly string[];
  /** Whether its Result includes an estimated Band Score. */
  readonly bandScore: boolean;
};

export type TierOutlook = {
  /** The Tier the Student is on now (a Trial's Tier during a Trial) gives a Band Score. */
  readonly bandScore: boolean;
  /** The name of the first Tier that gives a Band Score; null when none does. */
  readonly bandComesWith: string | null;
  /** The Tiers above the Student's, lower first; empty on the highest. */
  readonly above: readonly TierAbove[];
};

function aboveOf(tier: TierSetting, rank: PaidRank): TierAbove {
  return {
    name: tier.name,
    rank,
    price: tier.price,
    gives: tierGives(tier),
    bandScore: tier.result.bandScore,
  };
}

export async function tierOutlook(db: Executor, studentId: string, at: Date): Promise<TierOutlook> {
  const { standing, tiers } = await rulesAt(db, studentId, at);
  const paid = [aboveOf(tiers[1], 1), aboveOf(tiers[2], 2)];
  return {
    bandScore: tiers[standing.rank].result.bandScore,
    bandComesWith: tiers.find((tier) => tier.result.bandScore)?.name ?? null,
    above: paid.filter((tier) => tier.rank > standing.rank),
  };
}
