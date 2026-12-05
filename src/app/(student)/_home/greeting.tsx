import type { ReactNode } from "react";

import { TierBadge, type TierShown } from "@/components/ui/tier-badge";
import { bandText } from "@/lib/forms/band-tables";
import { dateWords } from "@/lib/time";

import styles from "./home.module.css";
import { greetingWords, HOME } from "./words";

/**
 * The greeting (stories 32, 33 and 279; decision 141; design system 10.11 `.target-chip`):
 * "Hello" and the first name ("Welcome" before any Result), the Tier with the end of the Premium
 * Period or Trial, and the target band as a small violet badge when one is set. No exam date,
 * link or extra line under it; the banners and the waiting link's line follow as children.
 */
export type GreetingShown = {
  readonly name: string;
  readonly hasResults: boolean;
  readonly targetBand: number | null;
  readonly tier: TierShown & { readonly endsAt: Date | null };
};

function TargetChip({ band }: Readonly<{ band: number }>): ReactNode {
  const shown = bandText(band);
  return (
    <span className={styles["target"]} role="img" aria-label={`Your target band is ${shown}`}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="9" />
        <circle cx="12" cy="12" r="5" />
        <circle cx="12" cy="12" r="1.6" className={styles["dot"]} />
      </svg>
      <span>
        <small>{HOME.targetBand}</small>
        <b>{shown}</b>
      </span>
    </span>
  );
}

function TierLine({ tier }: Readonly<{ tier: GreetingShown["tier"] }>): ReactNode {
  const until = tier.endsAt === null ? null : `until ${dateWords(tier.endsAt)}`;
  return (
    <span className={styles["tier"]} data-home-tier="">
      <span className="sr-only">Your Tier: </span>
      <TierBadge tier={tier} />
      {until === null ? null : <span className={styles["until"]}>{until}</span>}
    </span>
  );
}

export function Greeting({
  shown,
  children,
}: Readonly<{ shown: GreetingShown; children?: ReactNode }>): ReactNode {
  return (
    <div className={styles["hello"]}>
      <h1>{greetingWords(shown.name, shown.hasResults)}</h1>
      <div className={styles["chips"]}>
        <TierLine tier={shown.tier} />
        {shown.targetBand === null ? null : <TargetChip band={shown.targetBand} />}
      </div>
      {children}
      {shown.hasResults ? null : <p className={styles["empty"]}>{HOME.empty}</p>}
    </div>
  );
}
