import { ArrowRight, Check, Clock, ListChecks, Lock, Sparkles, TriangleAlert } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { ComingSoon } from "@/components/ui/coming-soon";
import { Bow } from "@/components/ui/wrapped-piece";
import { staggerStyle } from "@/lib/motion";

import { KIND_NAMES } from "../_words/test-words";
import styles from "../tests.module.css";
import type { TestCardView } from "./view";
import { givesWords, lockedLabel, lockWords, scoreLine, takenWords, TESTS } from "./words";

/**
 * A Test card (design system 10.6 and 10.12; stories 63, 64 and 67; prototype: Tests): its Test
 * Kind, title, length and size, and its state as a word with a mark (never colour alone): "New",
 * "Taken" with the last and best score, "None left this month", "Coming soon", or wrapped like a
 * present when the Tier does not include it, as a link to the Tiers page.
 */

const ICON = { "aria-hidden": true, strokeWidth: 2.6 } as const;

function Meta({ card }: Readonly<{ card: TestCardView }>): ReactNode {
  return (
    <p className={styles["meta"]}>
      <span>
        <Clock {...ICON} />
        {card.minutes} min
      </span>
      <span>
        <ListChecks {...ICON} />
        {card.size}
      </span>
    </p>
  );
}

function Badge({ card }: Readonly<{ card: TestCardView }>): ReactNode {
  if (card.offer.state === "later") return <ComingSoon />;
  if (card.offer.state === "none-left")
    return (
      <span className={styles["tag"]} data-tag="warn">
        <TriangleAlert {...ICON} />
        {TESTS.noneLeft}
      </span>
    );
  if (card.taken !== null)
    return (
      <span className={styles["tag"]} data-tag="done">
        <Check {...ICON} />
        {takenWords(card.taken.times)}
      </span>
    );
  return (
    <span className={styles["tag"]} data-tag="new">
      <Sparkles {...ICON} />
      {TESTS.isNew}
    </span>
  );
}

function Scores({ card }: Readonly<{ card: TestCardView }>): ReactNode {
  const line = card.taken === null ? null : scoreLine(card.taken);
  if (line === null) return null;
  return (
    <p className={styles["prev"]}>
      {TESTS.lastScore} <b>{line.last}</b>
      {line.best === null ? null : (
        <>
          {" · "}
          {TESTS.best} <b>{line.best}</b>
        </>
      )}
    </p>
  );
}

function Head({ card }: Readonly<{ card: TestCardView }>): ReactNode {
  return (
    <div className={styles["chead"]}>
      <span className={styles["tags"]}>
        <span className={styles["tag"]} data-tag="m">
          {KIND_NAMES[card.kind]}
        </span>
        {card.offer.state === "locked" ? null : <Badge card={card} />}
      </span>
      <h3>{card.title}</h3>
    </div>
  );
}

function Locked({ card, index }: Readonly<{ card: TestCardView; index: number }>): ReactNode {
  if (card.offer.state !== "locked") return null;
  const { comesWith, gives } = card.offer;
  return (
    <Link
      className={`${styles["tcard"] ?? ""} enter`}
      data-locked="true"
      href="/tiers"
      style={staggerStyle(index)}
      aria-label={lockedLabel(card.title, comesWith)}
    >
      <Head card={card} />
      <Meta card={card} />
      <span className={styles["lock"]}>
        <Lock {...ICON} />
        <span>
          <b>{lockWords(comesWith)}</b>
          {gives.length === 0 ? null : <> {givesWords(gives)}</>}
        </span>
      </span>
      <Bow />
    </Link>
  );
}

function Body({ card }: Readonly<{ card: TestCardView }>): ReactNode {
  const again = card.taken !== null && card.offer.state === "open";
  return (
    <>
      <Head card={card} />
      <Meta card={card} />
      <Scores card={card} />
      {again ? (
        <span className={styles["again"]}>
          {TESTS.again}
          <ArrowRight {...ICON} />
        </span>
      ) : null}
      {card.href === null ? null : <ArrowRight className={styles["go"]} {...ICON} />}
    </>
  );
}

export function TestCard({
  card,
  index,
}: Readonly<{ card: TestCardView; index: number }>): ReactNode {
  if (card.offer.state === "locked") return <Locked card={card} index={index} />;
  const className = `${styles["tcard"] ?? ""} enter`;
  if (card.href === null)
    return (
      <div className={className} data-later="true" style={staggerStyle(index)}>
        <Body card={card} />
      </div>
    );
  return (
    <Link className={className} href={card.href} style={staggerStyle(index)}>
      <Body card={card} />
    </Link>
  );
}
