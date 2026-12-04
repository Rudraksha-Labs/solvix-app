"use server";

import { revalidatePath } from "next/cache";

import { getDatabase } from "@/lib/db";
import type { Logger } from "@/lib/logger";
import { bandTablesForm, premiumForm, tiersForm, trialForm } from "@/lib/forms/settings";
import type { AccountUser } from "@/modules/accounts";
import { changeSetting, type SettingChangeResult, type SettingKey } from "@/modules/settings";

import { defineAdminAction } from "../../../_server/admin";

/**
 * The Settings page's actions (stories 234 to 243). Each is an admin action (same origin, the
 * section's strict schema, the admin guard); the Settings module checks the value again, stores
 * it, writes the history and the Admin action record, and the change is live at once. The log
 * line says which section and how it went, never the values.
 */

async function save(
  key: SettingKey,
  value: unknown,
  context: { readonly admin: AccountUser; readonly logger: Logger },
): Promise<SettingChangeResult> {
  const admin = { id: context.admin.id, name: context.admin.name };
  const result = await changeSetting(getDatabase(), { key, value, admin });
  const outcome = result.ok ? "saved" : "refused";
  context.logger.info("settings changed", {
    key,
    outcome,
    changes: result.ok ? result.changes : 0,
  });
  if (result.ok) revalidatePath("/admin/settings");
  return result;
}

export const saveTiers = defineAdminAction(tiersForm, async (input, context) =>
  save("tiers", input.value, context),
);

export const savePremium = defineAdminAction(premiumForm, async (input, context) =>
  save("premium", input.value, context),
);

export const saveTrial = defineAdminAction(trialForm, async (input, context) =>
  save("trial", input.value, context),
);

export const saveBandTables = defineAdminAction(bandTablesForm, async (input, context) =>
  save("bandTables", input.value, context),
);
