"use server";

import { revalidatePath } from "next/cache";

import { getDatabase } from "@/lib/db";
import type { Logger } from "@/lib/logger";
import { aiProviderForm } from "@/lib/forms/ai-provider";
import { bandTablesForm, premiumForm, tiersForm, trialForm } from "@/lib/forms/settings";
import type { AccountUser } from "@/modules/accounts";
import { testConnection, type ConnectionOutcome } from "@/modules/marking";
import {
  changeAiProvider,
  changeSetting,
  type SettingChangeResult,
  type SettingKey,
} from "@/modules/settings";

import { defineAdminAction } from "../../../_server/admin";
import { keySealer, providerDeps } from "../../../_server/ai-provider";

/**
 * The Settings page's actions (stories 234 to 243). Each is an admin action (same origin, the
 * section's strict schema, the admin guard); the Settings module checks the value again, stores
 * it, writes the history and the Admin action record, and the change is live at once. The log
 * line says which section and how it went, never the values.
 */

type Context = { readonly admin: AccountUser; readonly logger: Logger };

function saved(
  key: SettingKey,
  result: SettingChangeResult,
  context: Context,
): SettingChangeResult {
  const outcome = result.ok ? "saved" : "refused";
  context.logger.info("settings changed", {
    key,
    outcome,
    changes: result.ok ? result.changes : 0,
  });
  if (result.ok) revalidatePath("/admin/settings");
  return result;
}

async function save(
  key: SettingKey,
  value: unknown,
  context: Context,
): Promise<SettingChangeResult> {
  const admin = { id: context.admin.id, name: context.admin.name };
  return saved(key, await changeSetting(getDatabase(), { key, value, admin }), context);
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

/**
 * Settings › AI Provider (ticket 30; stories 244 and 246): a pasted key is sealed before it is
 * stored and never logged; the log line says only the section and how it went.
 */
export const saveAiProvider = defineAdminAction(aiProviderForm, async (input, context) => {
  const admin = { id: context.admin.id, name: context.admin.name };
  const change = { draft: input.value, admin, seal: keySealer() };
  return saved("aiProvider", await changeAiProvider(getDatabase(), change), context);
});

/**
 * "Test the connection" (story 245): the provider on the page is sent a tiny request, with the
 * pasted key or the saved one. Changes nothing. The log says the provider and the kind of
 * problem, never the key or the provider's message.
 */
export const testAiConnection = defineAdminAction(
  aiProviderForm,
  async (input, context): Promise<ConnectionOutcome> => {
    const outcome = await testConnection(getDatabase(), input.value, providerDeps());
    context.logger.info("ai provider connection tested", {
      provider: input.value.provider,
      outcome: outcome.ok ? "connected" : "failed",
      problem: outcome.problem,
    });
    return outcome;
  },
);
