// Breaks solvix/tier-rules: reads the Tier rules outside the Entitlements module (ADR 0003).
import { readSetting } from "@/modules/settings";
import { getDatabase } from "@/lib/db";

export async function allowanceOfFreeTier(): Promise<number> {
  const tiers = await readSetting(getDatabase(), "tiers");
  return tiers[0].allowance.express;
}
