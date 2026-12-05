import type { ReactNode } from "react";

import styles from "./request.module.css";

/**
 * How to pay (stories 155 and 237; decision 65): the payment instructions the Admin wrote in
 * Settings, in full, as plain text (DS-23); the only page that shows them.
 */
export function HowToPay({
  instructions,
  payLine,
}: Readonly<{ instructions: string; payLine: string }>): ReactNode {
  return (
    <section className={styles["card"]} aria-labelledby="how-to-pay">
      <h2 id="how-to-pay">How to pay</h2>
      <p className={styles["instructions"]}>
        {instructions === ""
          ? "Solvix has not written how to pay yet. Please ask Solvix before you pay."
          : instructions}
      </p>
      <p className={styles["muted"]}>{payLine}</p>
    </section>
  );
}
