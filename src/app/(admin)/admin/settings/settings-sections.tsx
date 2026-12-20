"use client";

import { ChevronDown } from "lucide-react";
import { useState, type ReactNode } from "react";

import type { BandTablesSetting } from "@/lib/forms/band-tables";
import type { PremiumSetting, TiersSetting, TrialSetting } from "@/lib/forms/settings";
import type { SettingHistoryLine } from "@/modules/settings";

import { AiProviderSection } from "./ai-section";
import { BandsSection } from "./bands-section";
import { HistorySection } from "./history-section";
import { PremiumSection } from "./premium-section";
import styles from "./settings.module.css";
import { TiersSection } from "./tiers-section";
import { TrialSection } from "./trial-section";
import type { AiProviderShown, ServerAiShown } from "./words";

export type SettingsShown = {
  readonly tiers: TiersSetting;
  readonly premium: PremiumSetting;
  readonly trial: TrialSetting;
  readonly bandTables: BandTablesSetting;
  readonly ai: {
    readonly shown: AiProviderShown;
    readonly checklistVersion: number;
    /** The AI Provider the server's environment sets, used instead of the Setting. */
    readonly server?: ServerAiShown;
  };
  readonly history: readonly SettingHistoryLine[];
  /** The address to show each saved payment picture, by the picture's id (Payment Methods). */
  readonly paymentPictures: Readonly<Record<string, string>>;
};

type SectionId = "tiers" | "premium" | "trial" | "bands" | "ai" | "history";

const SECTIONS: readonly { id: SectionId; name: string; line: string }[] = [
  {
    id: "tiers",
    name: "Tiers",
    line: "Monthly Allowances, what a Result includes, names and prices",
  },
  {
    id: "premium",
    name: "Premium",
    line: "Payment instructions, payment methods and the default Premium Period",
  },
  { id: "trial", name: "Trial", line: "The Tier and the number of days a linked Student is given" },
  {
    id: "bands",
    name: "Band tables",
    line: "Correct answers to Band Score, for Reading and Listening",
  },
  { id: "ai", name: "AI Provider", line: "Who does the Marking, and the key" },
  { id: "history", name: "History", line: "Who changed what" },
];

function body(id: SectionId, shown: SettingsShown): ReactNode {
  switch (id) {
    case "tiers":
      return <TiersSection tiers={shown.tiers} />;
    case "premium":
      return (
        <PremiumSection
          premium={shown.premium}
          tiers={shown.tiers}
          pictures={shown.paymentPictures}
        />
      );
    case "trial":
      return <TrialSection trial={shown.trial} tiers={shown.tiers} />;
    case "bands":
      return <BandsSection tables={shown.bandTables} />;
    case "ai":
      return (
        <AiProviderSection
          shown={shown.ai.shown}
          checklistVersion={shown.ai.checklistVersion}
          server={shown.ai.server ?? null}
        />
      );
    case "history":
      return <HistorySection history={shown.history} />;
  }
}

/**
 * The Settings page's sections (story 241; prototype: Admin, Settings): one open at a time, each
 * opened by its heading's button; Tiers is open first. The band tables came with ticket 23, the AI
 * Provider with ticket 30.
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
