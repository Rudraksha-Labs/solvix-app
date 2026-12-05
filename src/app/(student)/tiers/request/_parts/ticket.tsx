import type { ReactNode } from "react";

import { TierMark } from "@/components/ui/tier-badge";

import styles from "./request.module.css";

/**
 * The Premium Request's ticket (prototype: Premium Request): the chosen Tier's colour by rank
 * (DS-9), what it is ("Premium Request" or "Upgrade from Plus"), the Tier's name and the amount,
 * and a stamp saying where it is, in words.
 */
export function Ticket({
  rank,
  eyebrow,
  name,
  amount,
  stamp,
}: Readonly<{
  rank: 1 | 2;
  eyebrow: string;
  name: string;
  amount: string;
  stamp: { readonly big: string; readonly small: string };
}>): ReactNode {
  return (
    <section
      className={styles["ticket"]}
      data-m={rank === 2 ? "gold" : "brand"}
      aria-label={eyebrow}
    >
      <div className={styles["ticketA"]}>
        <span className={styles["eyebrow"]}>{eyebrow}</span>
        <h1>{name}</h1>
        <p>{amount}</p>
      </div>
      <div className={styles["ticketB"]}>
        <span className={styles["stamp"]}>
          <TierMark rank={rank} />
          <b>{stamp.big}</b>
          <small>{stamp.small}</small>
        </span>
      </div>
    </section>
  );
}
