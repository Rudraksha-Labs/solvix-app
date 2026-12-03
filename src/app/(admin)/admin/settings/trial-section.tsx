"use client";

import { useState, type ReactNode } from "react";

import { trialSetting, type TiersSetting, type TrialSetting } from "@/lib/forms/settings";

import { saveTrial } from "./actions";
import { fieldProblem, Group, NotSaved, Row, SaveBar } from "./parts";
import styles from "./settings.module.css";
import { useSettingSave } from "./use-setting-save";
import { trialFieldsOf, type TrialFields } from "./words";

/**
 * Settings › Trial (story 239): which paid Tier a Student is given when their Consultancy Link
 * is approved, and for how many days, counted from the day of the approval.
 */
export function TrialSection({
  trial,
  tiers,
}: Readonly<{ trial: TrialSetting; tiers: TiersSetting }>): ReactNode {
  const [draft, setDraft] = useState(() => trialFieldsOf(trial));
  const saving = useSettingSave(saveTrial, trialSetting);
  return (
    <>
      <NotSaved saving={saving} />
      <Group first>
        <div className={styles["grid"]} data-wide="true">
          <Row id="st-trial-tier" label="Tier given" problem={saving.problem("tierRank")}>
            <select
              id="st-trial-tier"
              className={styles["inp"]}
              value={draft.tierRank}
              aria-describedby="st-trial-h"
              onChange={(event) => {
                setDraft({ ...draft, tierRank: event.currentTarget.value });
              }}
            >
              <option value="1">{tiers[1].name}</option>
              <option value="2">{tiers[2].name}</option>
            </select>
          </Row>
          <Days draft={draft} setDraft={setDraft} problem={saving.problem("days")} />
        </div>
        <p className={styles["hint"]} id="st-trial-h">
          The Tier is one of the paid Tiers. Days are whole days, counted from the day an Admin
          approves the Student&apos;s Consultancy Link. A Student gets one Trial.
        </p>
      </Group>
      <p className={styles["muted"]}>A change applies to Trials that start after it is saved.</p>
      <SaveBar saving={saving} label="Save the Trial" draft={draft} />
    </>
  );
}

function Days({
  draft,
  setDraft,
  problem,
}: Readonly<{
  draft: TrialFields;
  setDraft: (draft: TrialFields) => void;
  problem: string | undefined;
}>): ReactNode {
  return (
    <Row id="st-trial-days" label="Number of days" problem={problem}>
      <input
        id="st-trial-days"
        className={`${styles["inp"] ?? ""} ${styles["narrow"] ?? ""}`}
        inputMode="numeric"
        autoComplete="off"
        value={draft.days}
        {...fieldProblem("st-trial-days", problem, "st-trial-h")}
        onChange={(event) => {
          setDraft({ ...draft, days: event.currentTarget.value });
        }}
      />
      <span className={styles["unit"]}>days</span>
    </Row>
  );
}
