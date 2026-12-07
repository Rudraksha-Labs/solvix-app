import { ChevronRight, Hourglass } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import styles from "./tier-badge.module.css";

/**
 * A Tier as the server says it is (story 43; design system 2.6 and 10.12). Its name comes from
 * Settings; its look comes from its rank alone (0 the free Tier, 1 the lower paid Tier, 2 the
 * higher), never from its name (DS-9, ADR 0003).
 */
export type TierShown = {
  readonly name: string;
  readonly rank: 0 | 1 | 2;
  /** On a Trial: the Trial Tier's rules for a few days (ticket 14). */
  readonly trial?: boolean;
};

/** The Tiers page, where the badge leads (ticket 37). */
export const TIERS_PAGE = "/tiers";

/** A paid Tier's own mark, so colour is never the only sign (DS-4): a gem, or a crown. */
export function TierMark({ rank }: Readonly<{ rank: TierShown["rank"] }>): ReactNode {
  if (rank === 0) return null;
  return (
    <svg
      viewBox="0 0 48 48"
      aria-hidden="true"
      className={styles["mark"]}
      data-tier-mark={rank === 1 ? "gem" : "crown"}
    >
      {rank === 1 ? (
        <path d="M24 5 43 24 24 43 5 24z" />
      ) : (
        <>
          <path d="M7 34 4 13l11 9 9-15 9 15 11-9-3 21z" />
          <rect x="7" y="37" width="34" height="5" rx="2.5" />
        </>
      )}
    </svg>
  );
}

/**
 * What a badge shows (owner, 6 December 2026): on a Trial only the word "Trial" with its own
 * white hourglass, the same everywhere; otherwise the Tier's mark and name. The Tier on Trial
 * is still said to screen readers by the chip's label.
 */
function BadgeInside({
  tier,
  nameClass,
}: Readonly<{ tier: TierShown; nameClass?: string | undefined }>): ReactNode {
  if (tier.trial === true)
    return (
      <>
        <Hourglass
          aria-hidden="true"
          strokeWidth={2.6}
          className={styles["hourglass"]}
          data-tier-mark="hourglass"
        />
        <span className={nameClass}>Trial</span>
      </>
    );
  return (
    <>
      <TierMark rank={tier.rank} />
      <span className={nameClass}>{tier.name}</span>
    </>
  );
}

/** The Tier as a small badge inside a page: its mark and name, or "Trial" on a Trial. */
export function TierBadge({ tier }: Readonly<{ tier: TierShown }>): ReactNode {
  return (
    <span
      className={styles["badge"]}
      data-rank={tier.rank}
      data-trial={tier.trial === true ? "on" : undefined}
    >
      <BadgeInside tier={tier} />
    </span>
  );
}

/** The Tier badge at the top of every Student screen: a link to the Tiers page that says so. */
export function TierChip({ tier }: Readonly<{ tier: TierShown }>): ReactNode {
  return (
    <Link
      href={TIERS_PAGE}
      className={`${styles["badge"] ?? ""} ${styles["chip"] ?? ""}`}
      data-rank={tier.rank}
      data-trial={tier.trial === true ? "on" : undefined}
      aria-label={`Your Tier: ${tier.name}${tier.trial === true ? ", on a Trial" : ""}. See Tiers`}
    >
      <BadgeInside tier={tier} nameClass={styles["name"]} />
      <ChevronRight aria-hidden="true" strokeWidth={3} className={styles["chevron"]} />
    </Link>
  );
}
