import type { TierRank } from "@/lib/forms/settings";
import type { PaidRank } from "@/modules/premium";

/**
 * What the Tiers page may offer a Student (ticket 37; stories 28 and 151 to 154; decisions 71 to
 * 74; spec, Tiers, Premium and the Trial): on the free Tier or a Trial, a request for each paid
 * Tier; on the lower paid Tier, the upgrade to the higher at the difference in price, keeping the
 * end date; on the higher, nothing; on a paid Tier with seven days or fewer left (and not yet
 * renewed), Renew on the Student's own Tier. Pure: the prices come from Settings.
 */

/** "Renew" shows on the Student's own Tier with this many days or fewer left (decision 74). */
export const RENEW_DAYS = 7;

/** Where the Student stands, as the offers need it. */
export type OfferCover = {
  readonly rank: TierRank;
  readonly trial: boolean;
  /** Whole calendar days left in Nepal time; null on the free Tier. */
  readonly daysLeft: number | null;
  /** A later Premium Period is already waiting to follow this one. */
  readonly renewed: boolean;
  readonly endsAt: Date | null;
};

/** Each Tier's price by rank, in whole rupees, or null while none is set in Settings. */
export type TierPrices = readonly [null | number, null | number, null | number];

export type TierOffer =
  | {
      readonly kind: "new" | "renewal";
      readonly rank: PaidRank;
      /** The Tier's price, or null while none is set. */
      readonly amount: number | null;
    }
  | {
      readonly kind: "upgrade";
      readonly rank: 2;
      /** The higher price minus the lower, never below 0; null while either is not set. */
      readonly amount: number | null;
      /** The two prices of the sum shown ("Rs 2,500 − Rs 1,500 = Rs 1,000"). */
      readonly sum: { readonly higher: number; readonly lower: number } | null;
      /** The Premium Period keeps its end date (decision 73). */
      readonly keepsEnd: Date;
    };

function upgradeOf(prices: TierPrices, keepsEnd: Date): TierOffer {
  const [, lower, higher] = prices;
  if (lower === null || higher === null)
    return { kind: "upgrade", rank: 2, amount: null, sum: null, keepsEnd };
  return {
    kind: "upgrade",
    rank: 2,
    amount: Math.max(0, higher - lower),
    sum: { higher, lower },
    keepsEnd,
  };
}

function renewalOf(cover: OfferCover, rank: PaidRank, prices: TierPrices): TierOffer[] {
  const due = cover.daysLeft !== null && cover.daysLeft <= RENEW_DAYS && !cover.renewed;
  return due ? [{ kind: "renewal", rank, amount: prices[rank] }] : [];
}

export function offersFor(cover: OfferCover, prices: TierPrices): readonly TierOffer[] {
  if (cover.rank === 0 || cover.trial)
    return [
      { kind: "new", rank: 1, amount: prices[1] },
      { kind: "new", rank: 2, amount: prices[2] },
    ];
  const renewal = renewalOf(cover, cover.rank, prices);
  if (cover.rank === 2 || cover.endsAt === null) return renewal;
  return [...renewal, upgradeOf(prices, cover.endsAt)];
}
