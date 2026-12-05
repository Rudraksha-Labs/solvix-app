import { Check, TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";

import { PROOF_ACCEPT, PROOF_HINT } from "@/lib/forms/premium";

import type { PaidChoice, TierChoice, UpgradeShown } from "../../_parts/request-view";
import styles from "./request.module.css";

/**
 * The Premium Request form's parts (stories 155 and 156; design system 10.4): the Tier choice as
 * choice cards, the upgrade's sum, the proof's file field with its kinds and limit, and the
 * reason the last request was not approved.
 */

export function Choices({
  choices,
  chosen,
  choose,
}: Readonly<{
  choices: readonly TierChoice[];
  chosen: PaidChoice | null;
  choose: (choice: PaidChoice) => void;
}>): ReactNode {
  return (
    <fieldset className={styles["choose"]}>
      <legend>Which Tier did you pay for?</legend>
      {choices.map((item) => (
        <label
          key={item.choice}
          className={styles["opt"]}
          data-m={item.rank === 2 ? "gold" : "brand"}
        >
          <input
            type="radio"
            name="tier"
            value={item.choice}
            checked={chosen === item.choice}
            onChange={() => {
              choose(item.choice);
            }}
          />
          <span className={styles["face"]}>
            {item.name}
            {item.kind === "renewal" ? " (renewal)" : ""}
            <small>{item.price}</small>
            <Check aria-hidden="true" strokeWidth={3} />
          </span>
        </label>
      ))}
    </fieldset>
  );
}

export function UpgradeBox({ upgrade }: Readonly<{ upgrade: UpgradeShown }>): ReactNode {
  return (
    <div className={styles["upgrade"]}>
      <p className={styles["extra"]}>
        <span>
          {upgrade.fromName} to {upgrade.name}: extra to pay
        </span>
        <b>{upgrade.price}</b>
      </p>
      {upgrade.sum === null ? null : <p className={styles["muted"]}>{upgrade.sum}</p>}
      <p className={styles["muted"]}>{upgrade.keepsEnd}</p>
    </div>
  );
}

export function ProofField({
  problem,
  pick,
}: Readonly<{ problem: string | undefined; pick: (file: File | null) => void }>): ReactNode {
  const invalid = problem !== undefined && problem !== "";
  return (
    <div className={styles["field"]}>
      <label htmlFor="request-proof">Proof of payment</label>
      <div className={styles["file"]} data-invalid={invalid ? "true" : undefined}>
        <input
          id="request-proof"
          type="file"
          accept={PROOF_ACCEPT}
          aria-invalid={invalid ? "true" : undefined}
          aria-describedby={invalid ? "request-proof-error" : "request-proof-hint"}
          onChange={(event) => {
            pick(event.currentTarget.files?.[0] ?? null);
          }}
        />
      </div>
      <span id="request-proof-hint" className={styles["muted"]}>
        {PROOF_HINT}
      </span>
      {invalid ? (
        <span id="request-proof-error" className={styles["err"]}>
          {problem}
        </span>
      ) : null}
    </div>
  );
}

export function Rejected({ reason }: Readonly<{ reason: string }>): ReactNode {
  return (
    <div className={styles["reason"]} role="status">
      <b>
        <TriangleAlert aria-hidden="true" strokeWidth={2.6} />
        Your last request was not approved
      </b>
      {reason === "" ? null : <p>{reason}</p>}
      <p>Check the payment, take a clear picture that shows the amount, and send it again.</p>
    </div>
  );
}
