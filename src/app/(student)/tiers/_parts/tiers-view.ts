import { priceWords } from "@/lib/forms/settings";
import type { RequestKind } from "@/lib/forms/premium";
import { dateWords } from "@/lib/time";
import type { CoverShown, TierCard, TierLine, TierOffer, TiersPage } from "@/modules/entitlements";

import {
  daysLeftWords,
  keepsEndWords,
  leadWords,
  offerButton,
  sumWords,
  waitingWords,
} from "./words";

/**
 * The Tiers page as it is drawn (ticket 37; stories 28 and 150 to 154; prototype: Premium on
 * Basic, Plus, Max and a Trial): the lead, the line for a waiting request, and each Tier's card
 * with its price, what it includes, the Student's own mark and countdown, and the buttons the
 * offers allow. Decided on the server from Entitlements. Pure.
 */

export type PeriodShown = {
  readonly daysLeft: number;
  /** What follows the number: "days left", "day left", or "ends today" with no number. */
  readonly words: string;
  readonly ends: string;
  readonly started: string;
  readonly used: number;
  readonly total: number;
  readonly trial: boolean;
};

export type CardFoot =
  | { readonly kind: "button"; readonly label: string; readonly href: string }
  | {
      readonly kind: "upgrade";
      readonly label: string;
      readonly href: string;
      readonly extra: string;
      readonly sum: string | null;
      readonly keepsEnd: string;
    };

export type CardShown = {
  readonly rank: 0 | 1 | 2;
  readonly name: string;
  readonly description: string;
  readonly price: string;
  readonly per: string;
  readonly includes: readonly TierLine[];
  /** The Student's own Tier, or their Trial's. */
  readonly mine: "tier" | "trial" | null;
  readonly period: PeriodShown | null;
  /** On a Trial, under the free Tier: it comes back when the Trial ends. */
  readonly backNote: string | null;
  readonly foot: readonly CardFoot[];
};

export type TiersShown = {
  readonly lead: string;
  readonly waiting: string | null;
  readonly cards: readonly CardShown[];
};

export type WaitingRequest = { readonly kind: RequestKind; readonly tierRank: 1 | 2 };

function periodOf(cover: CoverShown, trial: boolean): PeriodShown {
  const words = daysLeftWords(cover.daysLeft);
  return {
    daysLeft: cover.daysLeft,
    words: cover.daysLeft <= 0 ? words : words.replace(/^\d+ /, ""),
    ends: dateWords(cover.endsAt),
    started: dateWords(cover.startsAt),
    used: cover.daysUsed,
    total: cover.daysTotal,
    trial,
  };
}

function footOf(offer: TierOffer, name: string): CardFoot {
  const button = offerButton(offer.kind, offer.rank, name);
  if (offer.kind !== "upgrade") return { kind: "button", ...button };
  return {
    kind: "upgrade",
    ...button,
    extra: offer.amount === null ? "Price not set yet" : priceWords(offer.amount),
    sum: offer.sum === null ? null : sumWords(offer.sum),
    keepsEnd: keepsEndWords(offer.keepsEnd),
  };
}

function priceOf(card: TierCard): string {
  if (card.rank === 0) return priceWords(0);
  return card.price === null ? "Price not set yet" : priceWords(card.price);
}

function cardOf(card: TierCard, page: TiersPage, per: string): CardShown {
  const { current } = page;
  const mine = card.rank === current.rank;
  const onTrial = current.trial;
  return {
    ...{ rank: card.rank, name: card.name, description: card.description, includes: card.includes },
    price: priceOf(card),
    per: card.rank === 0 || card.price === null ? "" : per,
    mine: mine ? (onTrial ? "trial" : "tier") : null,
    period: mine && current.cover !== null ? periodOf(current.cover, onTrial) : null,
    backNote:
      onTrial && card.rank === 0
        ? "Your Tier again when the trial ends, unless you pay for another."
        : null,
    foot: page.offers
      .filter((offer) => offer.rank === card.rank)
      .map((offer) => footOf(offer, card.name)),
  };
}

export function tiersView(
  page: TiersPage,
  per: string,
  waiting: WaitingRequest | null,
): TiersShown {
  const name = page.tiers[page.current.rank]?.name ?? "";
  const { trial, cover } = page.current;
  return {
    lead: leadWords({ name, trial, cover }, per),
    waiting:
      waiting === null
        ? null
        : waitingWords(waiting.kind, page.tiers[waiting.tierRank]?.name ?? ""),
    cards: page.tiers.map((card) => cardOf(card, page, per)),
  };
}
