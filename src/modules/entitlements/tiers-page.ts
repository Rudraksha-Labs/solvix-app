import type { Executor } from "@/lib/db";
import type { RequestChoice } from "@/lib/forms/premium";
import type { TierRank, TierSetting, TiersSetting } from "@/lib/forms/settings";
import { nepalDaysBetween } from "@/lib/time";
import { premiumCover, type PremiumCover, type RequestTerms } from "@/modules/premium";
import { readSetting } from "@/modules/settings";

import { offersFor, type TierOffer } from "./tier-offers";

/**
 * The Tiers page (ticket 37; stories 28 and 150 to 154): the three Tiers side by side with what
 * each includes, its Monthly Allowance and its price, all from Settings (ADR 0003); where the
 * Student stands (their Tier or Trial with its days left, end date and days used); and what the
 * page may offer them. Read fresh on every call. Also the terms of a Premium Request for a
 * choice the Student made, from the same offers, so the page and the request never disagree.
 */

/** One thing a Tier includes, in words; Full Mocks are "Coming soon" (decision 130). */
export type TierLine = { readonly text: string; readonly comingSoon: boolean };

export type TierCard = {
  readonly rank: TierRank;
  readonly name: string;
  readonly description: string;
  /** Whole rupees, or null while none is set (the free Tier has none). */
  readonly price: number | null;
  readonly includes: readonly TierLine[];
};

/** The Premium Period or Trial now: its dates and its days in Nepal time. */
export type CoverShown = {
  readonly startsAt: Date;
  readonly endsAt: Date;
  readonly daysLeft: number;
  readonly daysTotal: number;
  readonly daysUsed: number;
};

export type TiersPage = {
  readonly current: {
    readonly rank: TierRank;
    readonly trial: boolean;
    readonly cover: CoverShown | null;
  };
  readonly tiers: readonly TierCard[];
  readonly offers: readonly TierOffer[];
};

const plural = (count: number, one: string, many: string): string =>
  `${String(count)} ${count === 1 ? one : many}`;

function allowanceLines(tier: TierSetting): TierLine[] {
  const { express, module, full } = tier.allowance;
  const lines: TierLine[] = [];
  if (express > 0)
    lines.push({
      text: `${plural(express, "Express Mock", "Express Mocks")} a month`,
      comingSoon: false,
    });
  if (module > 0)
    lines.push({
      text: `${plural(module, "Module Mock", "Module Mocks")} a month, at the real exam length`,
      comingSoon: false,
    });
  if (full > 0)
    lines.push({ text: `${plural(full, "Full Mock", "Full Mocks")} a month`, comingSoon: true });
  return lines;
}

const WRITING_LINES = {
  none: [],
  bands: ["Writing marked by AI: a Band Score for each of the four Criteria"],
  detailed: [
    "Writing marked by AI: a Band Score for each of the four Criteria",
    "Writing: what went wrong or could have been better in your answer, under each Criterion",
  ],
} as const;

/** What a Tier includes, in words, from its Settings (DS-9: never in code). */
export function tierIncludes(tier: TierSetting): readonly TierLine[] {
  const { result } = tier;
  const results = [
    "The correct answers after every test",
    result.bandScore ? "An estimated Band Score on every Module Mock" : null,
    result.explanations
      ? "Why each answer is right, under every Reading and Listening question"
      : null,
    ...WRITING_LINES[result.writingMarking],
    "The Model Answer for every Writing task",
  ].filter((text) => text !== null);
  return [...allowanceLines(tier), ...results.map((text) => ({ text, comingSoon: false }))];
}

function cardOf(tier: TierSetting, rank: TierRank): TierCard {
  const { name, description, price } = tier;
  return { rank, name, description, price, includes: tierIncludes(tier) };
}

function shownCover(cover: PremiumCover, at: Date): CoverShown {
  const daysLeft = Math.max(0, nepalDaysBetween(at, cover.endsAt));
  const daysTotal = Math.max(1, nepalDaysBetween(cover.startsAt, cover.endsAt));
  const daysUsed = Math.min(daysTotal, Math.max(0, daysTotal - daysLeft));
  return { startsAt: cover.startsAt, endsAt: cover.endsAt, daysLeft, daysTotal, daysUsed };
}

function offersOf(cover: PremiumCover | null, shown: CoverShown | null, tiers: TiersSetting) {
  const prices = [tiers[0].price, tiers[1].price, tiers[2].price] as const;
  if (cover === null)
    return offersFor(
      { rank: 0, trial: false, daysLeft: null, renewed: false, endsAt: null },
      prices,
    );
  const { rank, trial, renewed, endsAt } = cover;
  return offersFor({ rank, trial, renewed, endsAt, daysLeft: shown?.daysLeft ?? null }, prices);
}

export async function tiersPage(db: Executor, studentId: string, at: Date): Promise<TiersPage> {
  const [cover, tiers] = await Promise.all([
    premiumCover(db, studentId, at),
    readSetting(db, "tiers"),
  ]);
  const shown = cover === null ? null : shownCover(cover, at);
  return {
    current: { rank: cover?.rank ?? 0, trial: cover?.trial ?? false, cover: shown },
    tiers: [cardOf(tiers[0], 0), cardOf(tiers[1], 1), cardOf(tiers[2], 2)],
    offers: offersOf(cover, shown, tiers),
  };
}

function offerFor(offers: readonly TierOffer[], choice: RequestChoice): TierOffer | undefined {
  if (choice === "upgrade") return offers.find((offer) => offer.kind === "upgrade");
  const rank = Number(choice);
  return offers.find((offer) => offer.kind !== "upgrade" && offer.rank === rank);
}

/**
 * The terms of a Premium Request for the Student's choice now (stories 151, 154 and 156): the
 * kind, the Tier and the amount the Tiers page offers; null when that choice is not offered.
 */
export async function requestTerms(
  db: Executor,
  studentId: string,
  choice: RequestChoice,
  at: Date,
): Promise<RequestTerms | null> {
  const page = await tiersPage(db, studentId, at);
  const offer = offerFor(page.offers, choice);
  if (offer === undefined) return null;
  const tierName = page.tiers[offer.rank]?.name ?? "";
  return { kind: offer.kind, tierRank: offer.rank, amount: offer.amount, tierName };
}
