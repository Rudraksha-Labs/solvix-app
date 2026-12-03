import "server-only";

import { headers } from "next/headers";

import { getDatabase } from "@/lib/db";
import { createRateLimiter, postgresRateLimitStore } from "@/lib/rate-limit";
import { clientAddress } from "@/lib/security/address";
import type { AskForLinkDeps } from "@/modules/consultancies";
import { studentTier, tierNames, trialTerms, trialView } from "@/modules/entitlements";
import { studentTrial, trialEligibility } from "@/modules/premium";

import type { TrialOffer } from "../(student)/_partner-code/words";
import type { LinkedTrial } from "../(student)/settings/_components/consultancy-link";

/**
 * Where the application puts Consultancies together (ADR 0001): the database and the limits on
 * Partner Code tries kept in PostgreSQL (ADR 0002: no state in memory), the address a request
 * came from, and the Trial a code leads to, from Entitlements (ADR 0003).
 */
export function partnerCodeDeps(): AskForLinkDeps {
  const db = getDatabase();
  return { db, limiter: createRateLimiter(postgresRateLimitStore(db)) };
}

export async function requestAddress(): Promise<string> {
  return clientAddress(await headers());
}

/**
 * The Trial approving this Student's Consultancy Link would give (story 239): its paid Tier's
 * name and days; null when none would start, as they pay or have had theirs (story 31).
 */
export async function trialOffer(studentId: string): Promise<TrialOffer | null> {
  const db = getDatabase();
  const eligibility = await trialEligibility(db, studentId, new Date());
  if (!eligibility.eligible) return null;
  const { tierName, days } = await trialTerms(db);
  return { tierName, days };
}

/** The ended Trial, for a Student on the free Tier now: its Tier's name and days. */
async function endedTrial(
  studentId: string,
  at: Date,
  names: readonly string[],
): Promise<LinkedTrial | null> {
  const db = getDatabase();
  const [trial, tier] = await Promise.all([
    studentTrial(db, studentId, at),
    studentTier(db, studentId, at),
  ]);
  if (trial?.state !== "ended" || tier.rank !== 0) return null;
  return { state: "ended", tierName: names[trial.tierRank] ?? "", days: trial.days };
}

/**
 * The Trial Settings › Consultancy shows under a link (stories 27 and 29): running, with its days
 * left and end; or ended, while the Student is not paying; and the free Tier's name.
 */
export async function linkedTrial(
  studentId: string,
): Promise<{ readonly shown: LinkedTrial | null; readonly freeTier: string }> {
  const db = getDatabase();
  const at = new Date();
  const [view, names] = await Promise.all([trialView(db, studentId, at), tierNames(db)]);
  if (view?.state === "running") return { shown: view, freeTier: names[0] };
  return { shown: await endedTrial(studentId, at, names), freeTier: names[0] };
}
