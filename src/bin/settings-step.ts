import type { Database } from "@/lib/db";
import { errorFields, type Logger } from "@/lib/logger";
import { seedSettings, type SettingKey } from "@/modules/settings";

/**
 * The migrate step's seeding of the Settings (TRD 5.3; ticket 10): each Setting gets its starting
 * value once, on first deploy, and a later deploy never overwrites what an Admin set. It never
 * throws: until a Setting is stored, reading it gives the same starting value.
 */
export async function settingsStep(deps: {
  readonly db: Database;
  readonly logger: Logger;
}): Promise<readonly SettingKey[] | "failed"> {
  try {
    const seeded = await seedSettings(deps.db);
    deps.logger.info("settings seeded", { seeded: seeded.join(",") || "none" });
    return seeded;
  } catch (error) {
    deps.logger.error("settings seeding failed", errorFields(error));
    return "failed";
  }
}
