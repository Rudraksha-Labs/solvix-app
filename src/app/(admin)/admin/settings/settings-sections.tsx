"use client";

import { ChevronDown } from "lucide-react";
import { useState, type ReactNode } from "react";

import type { PremiumSetting, TiersSetting, TrialSetting } from "@/lib/forms/settings";
import type { SettingHistoryLine } from "@/modules/settings";

import { HistorySection } from "./history-section";
import { PremiumSection } from "./premium-section";
import styles from "./settings.module.css";
import { TiersSection } from "./tiers-section";
import { TrialSection } from "./trial-section";

export type SettingsShown = {
  readonly tiers: TiersSetting;
  readonly premium: PremiumSetting;
  readonly trial: TrialSetting;
  readonly history: readonly SettingHistoryLine[];
};

type SectionId = "tiers" | "premium" | "trial" | "history";

const SECTIONS: readonly { id: SectionId; name: string; line: string }[] = [
  {
    id: "tiers",
    name: "Tiers",
    line: "Monthly Allowances, what a Result includes, names and prices",
  },
  { id: "premium", name: "Premium", line: "Payment instructions and the default Premium Period" },
  { id: "trial", name: "Trial", line: "The Tier and the number of days a linked Student is given" },
  { id: "history", name: "History", line: "Who changed what" },
];

function body(id: SectionId, shown: SettingsShown): ReactNode {
  switch (id) {
    case "tiers":
      return <TiersSection tiers={shown.tiers} />;
    case "premium":
      return <PremiumSection premium={shown.premium} />;
    case "trial":
      return <TrialSection trial={shown.trial} tiers={shown.tiers} />;
    case "history":
      return <HistorySection history={shown.history} />;
  }
}

/**
 * The Settings page's sections (story 241; prototype: Admin, Settings): one open at a time, each
 * opened by its heading's button; Tiers is open first. The band tables (ticket 23) and the AI
 * Provider (ticket 30) join as sections here.
 */
export function SettingsSections({ shown }: Readonly<{ shown: SettingsShown }>): ReactNode {
  const [open, setOpen] = useState<SectionId | null>("tiers");
  return (
    <div className={styles["sections"]}>
      {SECTIONS.map((section) => {
        const isOpen = open === section.id;
        return (
          <section className={styles["section"]} key={section.id} id={`set-${section.id}`}>
            <h2 className={styles["sectionHead"]}>
              <button
                type="button"
                aria-expanded={isOpen}
                aria-controls={`set-body-${section.id}`}
                onClick={() => {
                  setOpen(isOpen ? null : section.id);
                }}
              >
                <span className={styles["sectionWords"]}>
                  <b>{section.name}</b>
                  <span>{section.line}</span>
                </span>
                <ChevronDown aria-hidden="true" strokeWidth={2.2} />
              </button>
            </h2>
            {isOpen ? (
              <div className={styles["body"]} id={`set-body-${section.id}`}>
                {body(section.id, shown)}
              </div>
            ) : null}
          </section>
        );
      })}
    </div>
  );
}
