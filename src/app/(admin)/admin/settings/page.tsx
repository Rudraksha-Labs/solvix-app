import type { Metadata } from "next";
import type { ReactNode } from "react";

import { getDatabase } from "@/lib/db";
import { readSetting, settingsHistory } from "@/modules/settings";

import { requireAdmin } from "../../../_server/admin";
import { AdminPageHead } from "../_components/admin-page";
import { SettingsSections, type SettingsShown } from "./settings-sections";

export const metadata: Metadata = { title: "Settings" };

async function settingsShown(db = getDatabase()): Promise<SettingsShown> {
  const [tiers, premium, trial, bandTables, history] = await Promise.all([
    readSetting(db, "tiers"),
    readSetting(db, "premium"),
    readSetting(db, "trial"),
    readSetting(db, "bandTables"),
    settingsHistory(db),
  ]);
  return { tiers, premium, trial, bandTables, history };
}

/**
 * Settings (stories 234 to 243; ADR 0003; prototype: Admin, Settings): the Tiers, Premium, the
 * Trial, the band tables and the history of changes, one section open at a time. A saved change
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
