"use client";

import { useState, type ReactNode } from "react";

import {
  INSTRUCTIONS_MAX,
  monthsWords,
  PERIOD_MONTHS,
  premiumSetting,
  type PremiumSetting,
} from "@/lib/forms/settings";

import { savePremium } from "./actions";
import { fieldProblem, Group, NotSaved, Row, SaveBar } from "./parts";
import styles from "./settings.module.css";
import { useSettingSave, type SettingSave } from "./use-setting-save";
import { premiumFieldsOf, type PremiumFields } from "./words";

/**
 * Settings › Premium (stories 237 and 238): the payment instructions shown on the Premium
 * Request page, and the default length of a Premium Period, filled in when an Admin approves.
 */
export function PremiumSection({ premium }: Readonly<{ premium: PremiumSetting }>): ReactNode {
  const [draft, setDraft] = useState(() => premiumFieldsOf(premium));
  const saving = useSettingSave(savePremium, premiumSetting);
  return (
    <>
      <NotSaved saving={saving} />
      <Group first>
        <div className={styles["grid"]} data-wide="true">
          <Instructions draft={draft} setDraft={setDraft} problem={saving.problem} />
          <Row
            id="st-period"
            label="Default length of a Premium Period"
            problem={saving.problem("defaultPeriodMonths")}
          >
            <select
              id="st-period"
              className={styles["inp"]}
              value={draft.defaultPeriodMonths}
              onChange={(event) => {
                setDraft({ ...draft, defaultPeriodMonths: event.currentTarget.value });
              }}
            >
              {PERIOD_MONTHS.map((months) => (
                <option key={months} value={String(months)}>
                  {monthsWords(months)}
                </option>
              ))}
            </select>
          </Row>
        </div>
        <PremiumHint />
      </Group>
      <SaveBar saving={saving} label="Save Premium" draft={draft} />
    </>
  );
}

function Instructions({
  draft,
  setDraft,
  problem,
}: Readonly<{
  draft: PremiumFields;
  setDraft: (draft: PremiumFields) => void;
  problem: SettingSave["problem"];
}>): ReactNode {
  const pay = problem("paymentInstructions");
  return (
    <Row id="st-pay" label="Payment instructions" problem={pay}>
      <textarea
        id="st-pay"
        className={`${styles["inp"] ?? ""} ${styles["area"] ?? ""}`}
        rows={4}
        maxLength={INSTRUCTIONS_MAX}
        value={draft.paymentInstructions}
        {...fieldProblem("st-pay", pay, "st-pay-h")}
        onChange={(event) => {
          setDraft({ ...draft, paymentInstructions: event.currentTarget.value });
        }}
      />
    </Row>
  );
}

function PremiumHint(): ReactNode {
  return (
    <p className={styles["hint"]} id="st-pay-h">
      Students see the payment instructions on the Premium Request page, above the place to attach
      their proof of payment. The default length is filled in when an Admin approves a Premium
      Request, and can be changed for each request. Prices are set for each Tier, under Tiers.
    </p>
  );
}
