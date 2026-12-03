import type { Metadata } from "next";
import type { ReactNode } from "react";

import { getDatabase } from "@/lib/db";
import { readSetting, settingsHistory } from "@/modules/settings";

import { requireAdmin } from "../../../_server/admin";
import { AdminPageHead } from "../_components/admin-page";
import { SettingsSections } from "./settings-sections";

export const metadata: Metadata = { title: "Settings" };

/**
 * Settings (stories 234 to 242; ADR 0003; prototype: Admin, Settings): the Tiers, Premium, the
 * Trial and the history of changes, one section open at a time. A saved change is live at once
 * for every Student: nothing reads these values from anywhere but the Settings module.
 */
export default async function SettingsPage(): Promise<ReactNode> {
  await requireAdmin();
  const db = getDatabase();
  const [tiers, premium, trial, history] = await Promise.all([
    readSetting(db, "tiers"),
    readSetting(db, "premium"),
    readSetting(db, "trial"),
    settingsHistory(db),
  ]);
  return (
    <>
      <AdminPageHead title="Settings" line="A saved change is live at once for every Student." />
      <SettingsSections shown={{ tiers, premium, trial, history }} />
    </>
  );
}
