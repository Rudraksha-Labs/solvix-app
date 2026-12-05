import { Check } from "lucide-react";
import type { ReactNode } from "react";

import { ButtonLink } from "@/components/form/button";
import { TIERS_PAGE } from "@/components/ui/tier-badge";
import { staggerStyle } from "@/lib/motion";

import styles from "./home.module.css";
import type { AddsView } from "./view";
import { addsTitle, fromPriceWords, HOME, higherWords } from "./words";

/**
 * What Plus and Max add, for a Basic Student (story 39; prototype: Home `.adds`): what the next
 * Tier gives and what the higher Tier gives beyond it, every word and price from Settings
 * (ADR 0003), with the way to the Tiers page.
 */

const TICK = { "aria-hidden": true, strokeWidth: 3 } as const;

function Ticks({ lines }: Readonly<{ lines: readonly string[] }>): ReactNode {
  return (
    <ul className={styles["ticks"]}>
      {lines.map((line) => (
        <li key={line}>
          <Check {...TICK} />
          <span>{line}</span>
        </li>
      ))}
    </ul>
  );
}

export function TierAdds({ adds, index }: Readonly<{ adds: AddsView; index: number }>): ReactNode {
  const from = fromPriceWords(adds.from);
  return (
    <section
      className={`${styles["adds"] ?? ""} enter`}
      style={staggerStyle(index)}
      data-m="brand"
      aria-labelledby="h-adds"
    >
      <div className={styles["addshead"]}>
        <h2 id="h-adds">{addsTitle(adds.next.name)}</h2>
        {adds.next.bandScore ? (
          <span className={styles["stamp"]} aria-hidden="true">
            Band Score
          </span>
        ) : null}
      </div>
      <Ticks lines={adds.next.gives} />
      {adds.higher === null ? null : (
        <div className={styles["higher"]}>
          <b>{higherWords(adds.higher.name)}</b>
          <Ticks lines={adds.higher.gives} />
        </div>
      )}
      <div className={styles["addsgo"]}>
        <ButtonLink href={TIERS_PAGE}>{HOME.seeTiers}</ButtonLink>
        {from === null ? null : <span>{from}</span>}
      </div>
    </section>
  );
}
