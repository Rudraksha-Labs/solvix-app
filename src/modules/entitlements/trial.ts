import type { Executor } from "@/lib/db";
import type { TierSetting } from "@/lib/forms/settings";
import { nepalDaysBetween } from "@/lib/time";
import { studentTrial, type PaidRank } from "@/modules/premium";

import { rulesAt } from "./tier";

/**
 * A Student's Trial as Home and Settings show it (stories 27 and 29): while it runs, its Tier
 * (named by Settings), its days, how many calendar days are left and what it gives; once it has
 * run out, the news that it ended, until the Student has seen it. Decided on the server.
 */
export type TrialView =
  | {
      readonly state: "running";
      readonly tierName: string;
      readonly rank: PaidRank;
      readonly days: number;
      /** Whole calendar days left in Nepal time: 0 on its last day ("ends today"). */
      readonly daysLeft: number;
      readonly endsAt: Date;
      readonly gives: readonly string[];
    }
  | {
      readonly state: "ended";
      readonly tierName: string;
      readonly rank: PaidRank;
      readonly days: number;
      readonly gives: readonly string[];
    };

function mockWords(count: number): string {
  return count === 1 ? "1 Module Mock" : `${String(count)} Module Mocks`;
}

const WRITING_GIVES = {
  none: null,
  bands: "A Band Score for each Writing Criterion",
  detailed: "What went wrong in your Writing",
} as const;

/** What a Tier gives beyond Express Mocks, in words, from its Settings (DS-9: never in code). */
export function tierGives(tier: TierSetting): readonly string[] {
  const { allowance, result } = tier;
  const lines = [
    allowance.module > 0
      ? `${mockWords(allowance.module)} this month, at the real exam length`
      : null,
    result.bandScore ? "An estimated Band Score on every Module Mock" : null,
    result.explanations ? "Why each answer is right" : null,
    WRITING_GIVES[result.writingMarking],
  ];
  return lines.filter((line) => line !== null);
}

/**
 * The Trial to show this Student now, or null: never had one, paying (a Premium Period covers the
 * moment), or its end already seen.
 */
export async function trialView(
  db: Executor,
  studentId: string,
  at: Date,
): Promise<TrialView | null> {
  const [trial, { standing, tiers }] = await Promise.all([
    studentTrial(db, studentId, at),
    rulesAt(db, studentId, at),
  ]);
  if (trial === null) return null;
  const tier = tiers[trial.tierRank];
  const shown = {
    tierName: tier.name,
    rank: trial.tierRank,
    days: trial.days,
    gives: tierGives(tier),
  };
  if (trial.state === "ended") return trial.endNewsDue ? { state: "ended", ...shown } : null;
  if (!standing.trial) return null;
  return {
    state: "running",
    ...shown,
    daysLeft: Math.max(0, nepalDaysBetween(at, trial.endsAt)),
    endsAt: trial.endsAt,
  };
}
