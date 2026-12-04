import type { Executor } from "@/lib/db";
import type { TierRank, TiersSetting } from "@/lib/forms/settings";
import { tierAt, type PaidRank, type PremiumStanding } from "@/modules/premium";
import { readSetting } from "@/modules/settings";

/**
 * The Tier a Student is on, as the frame and Settings show it (story 43; design system 2.6): its
 * name and description from Settings, its rank (0 the free Tier, 1 the lower paid Tier, 2 the
 * higher) for its look (DS-9), whether it is a Trial, and when the Premium Period or Trial ends.
 * Decided on the server.
 */
export type StudentTier = {
  readonly name: string;
  readonly rank: TierRank;
  readonly trial: boolean;
  readonly endsAt: Date | null;
  readonly description: string;
};

/** The rules that apply to a Student at a moment: where they stand, and the Tiers from Settings. */
export type RulesAt = { readonly standing: PremiumStanding; readonly tiers: TiersSetting };

/**
 * Read fresh on every call (ADR 0003): the Tier from Premium (the Premium Period, else the Trial,
 * else Basic) and the Tier rules from Settings, so a change shows on the next page (story 57).
 */
export async function rulesAt(db: Executor, studentId: string, at: Date): Promise<RulesAt> {
  const [standing, tiers] = await Promise.all([
    tierAt(db, studentId, at),
    readSetting(db, "tiers"),
  ]);
  return { standing, tiers };
}

/** The Tier a Student is on now (story 43); a renamed Tier shows at once (story 240). */
export async function studentTier(
  db: Executor,
  studentId: string,
  at: Date = new Date(),
): Promise<StudentTier> {
  const { standing, tiers } = await rulesAt(db, studentId, at);
  const tier = tiers[standing.rank];
  return { ...standing, name: tier.name, description: tier.description };
}

/** The Trial an approved Consultancy Link gives (story 239): its Tier's name and rank, and its days. */
export type TrialTerms = {
  readonly tierName: string;
  readonly tierRank: PaidRank;
  readonly days: number;
};

export async function trialTerms(db: Executor): Promise<TrialTerms> {
  const [trial, tiers] = await Promise.all([readSetting(db, "trial"), readSetting(db, "tiers")]);
  const tierRank: PaidRank = trial.tierRank === 2 ? 2 : 1;
  return { tierName: tiers[tierRank].name, tierRank, days: trial.days };
}

/** The three Tiers' names by rank, from Settings (a rename shows at once, story 240). */
export async function tierNames(db: Executor): Promise<readonly [string, string, string]> {
  const tiers = await readSetting(db, "tiers");
  return [tiers[0].name, tiers[1].name, tiers[2].name];
}

/**
 * A Result feature a Tier may include (spec, What a Result shows): Writing Marking is the bands
 * with the counted facts, Writing details adds what went well and wrong (ticket 31).
 */
export type ResultFeature = "bandScore" | "explanations" | "writingMarking" | "writingDetails";

type TierResult = Awaited<ReturnType<typeof readSetting<"tiers">>>[number]["result"];

const INCLUDES: Readonly<Record<ResultFeature, (result: TierResult) => boolean>> = {
  bandScore: (result) => result.bandScore,
  explanations: (result) => result.explanations,
  writingMarking: (result) => result.writingMarking !== "none",
  writingDetails: (result) => result.writingMarking === "detailed",
};

/**
 * The name of the first Tier whose Result includes this feature, by the Settings now, for a
 * locked piece's "With Max" (story 136); null when no Tier includes it.
 */
export async function resultFeatureComesWith(
  db: Executor,
  feature: ResultFeature,
): Promise<string | null> {
  const tiers = await readSetting(db, "tiers");
  return tiers.find((tier) => INCLUDES[feature](tier.result))?.name ?? null;
}
