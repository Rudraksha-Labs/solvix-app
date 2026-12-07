import { ArrowRight, Check, Clock } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { ButtonLink } from "@/components/form/button";
import { ComingSoon } from "@/components/ui/coming-soon";
import { TierMark } from "@/components/ui/tier-badge";
import { REQUEST_PATH } from "@/lib/forms/premium";

import styles from "./tiers.module.css";
import { tokenRows } from "./token-rows";
import type { CardFoot, CardShown, PeriodShown, TiersShown } from "./tiers-view";

/**
 * The Tiers page (ticket 37; stories 28 and 150 to 154; decisions 65, 71 to 74 and 83;
 * prototype: Premium): the three Tiers side by side, each with its price, what it includes and
 * its buttons, the Student's own marked "Your Tier" or "Your trial" with its countdown. No
 * "how to pay" here: that is on the Premium Request page alone. It shows what the server decided.
 */

const ICON = { "aria-hidden": true, strokeWidth: 2.6 } as const;

/** Each Tier's colours by rank (DS-9): the free Tier mint, the lower violet, the higher gold. */
const COLOURS = { 0: "speaking", 1: "brand", 2: "gold" } as const;

/** The days of the Premium Period or Trial as tokens, used days dashed (10.11). */
const MOST_TOKENS = 62;

function Period({ period }: Readonly<{ period: PeriodShown }>): ReactNode {
  const what = period.trial ? "trial" : "Premium Period";
  const showsNumber = period.daysLeft > 0;
  const tokens = period.total <= MOST_TOKENS;
  return (
    <div
      className={styles["period"]}
      role="group"
      aria-label={`Your ${what}: ${showsNumber ? `${String(period.daysLeft)} ` : ""}${period.words}, ends ${period.ends}`}
    >
      <div className={styles["periodHead"]}>
        {showsNumber ? <b className={styles["days"]}>{period.daysLeft}</b> : null}
        <span>
          <span className={styles["daysWords"]}>{period.words}</span>
          <small>Ends {period.ends}</small>
        </span>
      </div>
      {tokens ? (
        <div className={styles["tokens"]} aria-hidden="true">
          {tokenRows(period.total).map((row) => (
            <div key={row[0]} className={styles["tokenRow"]}>
              {row.map((day) => (
                <i
                  key={day}
                  className={`${styles["token"] ?? ""} coin-in`}
                  data-used={day < period.used ? "true" : undefined}
                />
              ))}
            </div>
          ))}
        </div>
      ) : null}
      <p className={styles["tiny"]}>
        {String(period.used)} of {String(period.total)} days used · started {period.started}
      </p>
    </div>
  );
}

function Foot({ foot }: Readonly<{ foot: CardFoot }>): ReactNode {
  const button = (
    <ButtonLink href={foot.href} variant="module" className={styles["go"]}>
      {foot.label}
      <ArrowRight {...ICON} />
    </ButtonLink>
  );
  if (foot.kind === "button") return button;
  return (
    <>
      <div className={styles["upgrade"]}>
        <p className={styles["extra"]}>
          <span>Extra to pay</span>
          <b>{foot.extra}</b>
        </p>
        {foot.sum === null ? null : <p className={styles["tiny"]}>{foot.sum}</p>}
        <p className={styles["tiny"]}>{foot.keepsEnd}</p>
      </div>
      {button}
    </>
  );
}

function Mine({ mine }: Readonly<{ mine: CardShown["mine"] }>): ReactNode {
  if (mine === null) return null;
  const Mark = mine === "trial" ? Clock : Check;
  return (
    <span className={styles["yours"]}>
      <Mark {...ICON} />
      {mine === "trial" ? "Your trial" : "Your Tier"}
    </span>
  );
}

function Includes({ card }: Readonly<{ card: CardShown }>): ReactNode {
  return (
    <ul className={styles["ticks"]} aria-label={`${card.name} includes`}>
      {card.includes.map((line) => (
        <li key={line.text}>
          <Check {...ICON} />
          <span>
            {line.text} {line.comingSoon ? <ComingSoon /> : null}
          </span>
        </li>
      ))}
    </ul>
  );
}

function TierCardView({ card }: Readonly<{ card: CardShown }>): ReactNode {
  const own = card.mine === null ? "" : card.mine === "trial" ? ", your trial" : ", your Tier";
  return (
    <section
      className={`${styles["tier"] ?? ""} enter`}
      data-m={COLOURS[card.rank]}
      data-mine={card.mine ?? undefined}
      aria-label={`${card.name}${own}`}
    >
      <Mine mine={card.mine} />
      <div className={styles["name"]}>
        <span className={styles["chip"]} data-rank={card.rank}>
          {card.rank === 0 ? <i className={styles["dot"]} /> : <TierMark rank={card.rank} />}
        </span>
        <h2>{card.name}</h2>
      </div>
      <p className={styles["price"]}>
        {card.price}
        {card.per === "" ? null : <small> {card.per}</small>}
      </p>
      {card.description === "" ? null : <p className={styles["line"]}>{card.description}</p>}
      <Includes card={card} />
      <div className={styles["foot"]}>
        {card.backNote === null ? null : <p className={styles["tiny"]}>{card.backNote}</p>}
        {card.period === null ? null : <Period period={card.period} />}
        {card.foot.map((foot) => (
          <Foot key={foot.label} foot={foot} />
        ))}
      </div>
    </section>
  );
}

export function TiersPageView({
  shown,
  ended,
}: Readonly<{ shown: TiersShown; ended?: ReactNode }>): ReactNode {
  return (
    <div className={styles["page"]}>
      <header className={styles["head"]}>
        <h1>Tiers</h1>
        <p>{shown.lead}</p>
      </header>
      {shown.waiting === null ? null : (
        <p className={styles["sign"]} role="status">
          <Clock {...ICON} />
          <span>
            {shown.waiting} <Link href={REQUEST_PATH}>See it</Link>
          </span>
        </p>
      )}
      {ended}
      <div className={styles["tiers"]}>
        {shown.cards.map((card) => (
          <TierCardView key={card.rank} card={card} />
        ))}
      </div>
    </div>
  );
}
