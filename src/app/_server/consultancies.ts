import "server-only";

import { headers } from "next/headers";

import { getDatabase } from "@/lib/db";
import { createRateLimiter, postgresRateLimitStore } from "@/lib/rate-limit";
import { clientAddress } from "@/lib/security/address";
import type { AskForLinkDeps } from "@/modules/consultancies";
import { readSetting } from "@/modules/settings";

import type { TrialOffer } from "../(student)/_partner-code/words";

/**
 * Where the application puts Consultancies together (ADR 0001): the database and the limits on
 * Partner Code tries kept in PostgreSQL (ADR 0002: no state in memory), the address a request
 * came from, and the Trial a code leads to, read from Settings (ADR 0003).
 */
export function partnerCodeDeps(): AskForLinkDeps {
  const db = getDatabase();
  return { db, limiter: createRateLimiter(postgresRateLimitStore(db)) };
}

export async function requestAddress(): Promise<string> {
  return clientAddress(await headers());
}

/** The Trial an approved Consultancy Link gives (story 239): its paid Tier's name and days. */
export async function trialOffer(): Promise<TrialOffer> {
  const db = getDatabase();
  const [trial, tiers] = await Promise.all([readSetting(db, "trial"), readSetting(db, "tiers")]);
  return { days: trial.days, tierName: tiers.at(trial.tierRank)?.name ?? tiers[1].name };
}
