import type { Metadata } from "next";
import type { ReactNode } from "react";

import { getDatabase, type Executor } from "@/lib/db";
import { CHECKLIST_VERSION } from "@/modules/marking";
import { readSetting, settingsHistory } from "@/modules/settings";

import { requireAdmin } from "../../../_server/admin";
import { AdminPageHead } from "../_components/admin-page";
import { SettingsSections, type SettingsShown } from "./settings-sections";
import { aiProviderShownOf } from "./words";

export const metadata: Metadata = { title: "Settings" };

async function settingsShown(db = getDatabase()): Promise<SettingsShown> {
  const [tiers, premium, trial, bandTables, history] = await Promise.all([
    readSetting(db, "tiers"),
    readSetting(db, "premium"),
    readSetting(db, "trial"),
    readSetting(db, "bandTables"),
    settingsHistory(db),
  ]);
  return { tiers, premium, trial, bandTables, ai: await aiShown(db), history };
}

/** The AI Provider as the page shows it: the sealed key stays here, only its ending is sent. */
async function aiShown(db: Executor): Promise<SettingsShown["ai"]> {
  const shown = aiProviderShownOf(await readSetting(db, "aiProvider"));
  return { shown, checklistVersion: CHECKLIST_VERSION };
}

/**
 * Settings (stories 234 to 246; ADR 0003; prototype: Admin, Settings): the Tiers, Premium, the
 * Trial, the band tables, the AI Provider (ticket 30) and the history of changes, one section open at a time. A saved change
 * is live at once for every Student: nothing reads these values but through the Settings module.
 */
export default async function SettingsPage(): Promise<ReactNode> {
  await requireAdmin();
  return (
    <>
      <AdminPageHead title="Settings" line="A saved change is live at once for every Student." />
      <SettingsSections shown={await settingsShown()} />
    </>
  );
}
