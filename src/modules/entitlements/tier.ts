import type { Executor } from "@/lib/db";
import { readSetting } from "@/modules/settings";

/**
 * The Tier a Student is on, as the frame shows it (story 43; design system 2.6): its name from
 * Settings and its rank (0 the free Tier, 1 the lower paid Tier, 2 the higher), never its name, for
 * its look (DS-9). Decided on the server.
 */
export type StudentTier = { readonly name: string; readonly rank: 0 | 1 | 2 };

/**
 * Every Student is on the free Tier until Premium and the Trial exist (ticket 14 replaces this);
 * its name is read from Settings on each call, so a renamed Tier shows at once (story 240).
 */
export async function studentTier(db: Executor): Promise<StudentTier> {
  const tiers = await readSetting(db, "tiers");
  return { rank: 0, name: tiers[0].name };
}
