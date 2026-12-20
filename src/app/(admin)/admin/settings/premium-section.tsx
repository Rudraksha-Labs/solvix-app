"use client";

import { useState, type ReactNode } from "react";

import { PRICE_LINE_MAX } from "@/lib/forms/price-line";
import {
  INSTRUCTIONS_MAX,
  monthsWords,
  PERIOD_MONTHS,
  premiumSetting,
  type PremiumSetting,
  type TiersSetting,
} from "@/lib/forms/settings";

import { savePremium } from "./actions";
import { fieldProblem, Group, NotSaved, Row, SaveBar } from "./parts";
import { PaymentMethodsEditor } from "./payment-methods-editor";
import styles from "./settings.module.css";
import { useSettingSave, type SettingSave } from "./use-setting-save";
import { premiumFieldsOf, priceLineSeen, type PremiumFields } from "./words";

/**
 * Settings › Premium (stories 237 and 238; Payment Methods work, stories 1 to 24; prototype:
 * `docs/design/payment-methods-prototype.html`, Settings › Premium): the payment instructions,
 * one short message with its character count; the price line, the Admin's words with `{prices}`
 * where the paid Tiers' prices go, shown finished as it is typed; the Payment Methods (ticket 02);
 * and the default length of a Premium Period, filled in when an Admin approves. One Save for the
 * whole section.
 */
export function PremiumSection({
  premium,
  tiers,
  pictures,
}: Readonly<{
  premium: PremiumSetting;
  tiers: TiersSetting;
  /** The address to show each saved payment picture, by the picture's id. */
  pictures: Readonly<Record<string, string>>;
}>): ReactNode {
  const [draft, setDraft] = useState(() => premiumFieldsOf(premium));
  const saving = useSettingSave(savePremium, premiumSetting);
  const fields = { draft, setDraft, problem: saving.problem };
  return (
    <>
      <NotSaved saving={saving} />
      <Group first>
        <div className={styles["grid"]} data-wide="true">
          <Instructions {...fields} />
          <PriceLine {...fields} tiers={tiers} />
        </div>
      </Group>
      <Methods {...fields} pictures={pictures} />
      <Group>
        <div className={styles["grid"]} data-wide="true">
          <Period {...fields} />
        </div>
        <PremiumHint />
      </Group>
      <SaveBar saving={saving} label="Save Premium" draft={draft} />
    </>
  );
}

type FieldProps = Readonly<{
  draft: PremiumFields;
  setDraft: (draft: PremiumFields) => void;
  problem: SettingSave["problem"];
}>;

/** The Payment Methods (ticket 02), with the pictures uploaded since the page opened. */
function Methods({
  draft,
  setDraft,
  problem,
  pictures,
}: FieldProps & { pictures: Readonly<Record<string, string>> }): ReactNode {
  const [shown, setShown] = useState(pictures);
  return (
    <Group>
      <PaymentMethodsEditor
        methods={draft.paymentMethods}
        setMethods={(paymentMethods) => {
          setDraft({ ...draft, paymentMethods });
        }}
        pictures={shown}
        addPicture={(fileId, url) => {
          setShown({ ...shown, [fileId]: url });
        }}
        problem={problem}
      />
    </Group>
  );
}

function Instructions({ draft, setDraft, problem }: FieldProps): ReactNode {
  const pay = problem("paymentInstructions");
  return (
    <Row id="st-pay" label="Payment instructions" problem={pay} stack>
      <textarea
        id="st-pay"
        className={`${styles["inp"] ?? ""} ${styles["area"] ?? ""}`}
        rows={3}
        maxLength={INSTRUCTIONS_MAX}
        value={draft.paymentInstructions}
        {...fieldProblem("st-pay", pay, "st-pay-h")}
        onChange={(event) => {
          setDraft({ ...draft, paymentInstructions: event.currentTarget.value });
        }}
      />
      <span className={styles["hint"]} id="st-pay-h">
        {draft.paymentInstructions.length} of {INSTRUCTIONS_MAX} characters. Keep it short: Students
        see it at the top of How to pay. Prices are set for each Tier, under Tiers.
      </span>
    </Row>
  );
}

function PriceLine({
  draft,
  setDraft,
  problem,
  tiers,
}: FieldProps & { tiers: TiersSetting }): ReactNode {
  const wrong = problem("priceLine");
  return (
    <Row id="st-price-line" label="Price line" problem={wrong} stack>
      <input
        id="st-price-line"
        className={styles["inp"]}
        maxLength={PRICE_LINE_MAX}
        value={draft.priceLine}
        {...fieldProblem("st-price-line", wrong, "st-price-line-h")}
        onChange={(event) => {
          setDraft({ ...draft, priceLine: event.currentTarget.value });
        }}
      />
      <span className={styles["hint"]} id="st-price-line-h">
        Shown under the payment instructions. Write {"{prices}"} where the prices go: Solvix puts in
        each paid Tier&apos;s name and price from Tiers. Leave it empty to show no price line.
      </span>
      <p className={styles["hint"]} aria-live="polite">
        <b>Students see:</b> {priceLineSeen(draft, tiers)}
      </p>
    </Row>
  );
}

function Period({ draft, setDraft, problem }: FieldProps): ReactNode {
  return (
    <Row
      id="st-period"
      label="Default length of a Premium Period"
      problem={problem("defaultPeriodMonths")}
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
  );
}

function PremiumHint(): ReactNode {
  return (
    <p className={styles["hint"]}>
      Students see the payment instructions and the price line on the Premium Request page, before
      the place to attach their proof of payment. The default length is filled in when an Admin
      approves a Premium Request, and can be changed for each request.
    </p>
  );
}
