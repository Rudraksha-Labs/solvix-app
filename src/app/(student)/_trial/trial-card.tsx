import { ArrowRight, Check } from "lucide-react";
import type { ReactNode } from "react";

import { ButtonLink } from "@/components/form/button";
import { TierBadge, TIERS_PAGE } from "@/components/ui/tier-badge";
import { dateWords } from "@/lib/time";

import { dayOfWords, trialTitle } from "../_components/trial-words";
import styles from "./trial.module.css";

/**
 * Home during a Trial (story 27; prototype: Home, "Trial running"): where it came from, the
 * Trial's Tier with the "Trial" mark, the days left (or that it ends today) with a token for each
 * day, what it gives, and a nudge to use it. Everything in it is decided on the server.
 */
export type RunningTrial = {
  readonly tierName: string;
  readonly rank: 1 | 2;
  readonly days: number;
  readonly daysLeft: number;
  readonly endsAt: Date;
  readonly gives: readonly string[];
};

const GIVES_SHOWN = 3;

function DayTokens({ trial }: Readonly<{ trial: RunningTrial }>): ReactNode {
  const used = Math.max(0, trial.days - trial.daysLeft);
  return (
    <div className={styles["days"]}>
      <span
        className={styles["tokens"]}
        role="img"
        aria-label={`${String(used)} of ${String(trial.days)} days used`}
      >
        {Array.from({ length: trial.days }, (_, day) => (
          <i key={day} className={styles["token"]} data-used={day < used ? "true" : undefined} />
        ))}
      </span>
      <span className={styles["small"]}>
        {dayOfWords(trial)} · ends {dateWords(trial.endsAt)}
      </span>
    </div>
  );
}

export function TrialCard({
  trial,
  consultancy,
}: Readonly<{ trial: RunningTrial; consultancy: string | null }>): ReactNode {
  const last = trial.daysLeft === 0;
  return (
    <section
      className={styles["card"]}
      data-m={trial.rank === 2 ? "gold" : "brand"}
      aria-labelledby="h-trial"
    >
      <div className={styles["top"]}>
        <span className={styles["eyebrow"]}>
          {consultancy === null ? "Your Trial" : `Your Trial, from ${consultancy}`}
        </span>
        <TierBadge tier={{ name: trial.tierName, rank: trial.rank, trial: true }} />
      </div>
      <h2 id="h-trial">{trialTitle(trial)}</h2>
      <DayTokens trial={trial} />
      <ul className={styles["ticks"]}>
        {trial.gives.slice(0, GIVES_SHOWN).map((line) => (
          <li key={line}>
            <Check aria-hidden="true" strokeWidth={3} />
            <span>{line}</span>
          </li>
        ))}
      </ul>
      <p className={styles["small"]}>
        {last ? "Use it today" : "Use it while it lasts"}: a Module Mock is the real exam length and
        gives an estimated Band Score.
      </p>
      <TrialActions tierName={trial.tierName} />
    </section>
  );
}

function TrialActions({ tierName }: Readonly<{ tierName: string }>): ReactNode {
  return (
    <div className={styles["acts"]}>
      <ButtonLink href="/tests">
        Open the Tests
        <ArrowRight aria-hidden="true" strokeWidth={2.6} />
      </ButtonLink>
      <ButtonLink href={TIERS_PAGE} variant="ghost">
        Keep {tierName} after the Trial
      </ButtonLink>
    </div>
  );
}
