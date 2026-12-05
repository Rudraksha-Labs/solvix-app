import { ArrowDown, ArrowRight, ArrowUp, Equal, History } from "lucide-react";
import type { ReactNode } from "react";

import { ButtonLink } from "@/components/form/button";
import type { ResultHistory, Trend } from "@/modules/results";

import { comparisonWords, RETAKE } from "../retake-words";
import styles from "./retake.module.css";

/**
 * A retake on a Result (ticket 35; story 140; decision 123; design system 10.11, Retake
 * comparison; prototype: a Result of a retake): the comparison with the time before, and "Take
 * this Test again". Words always carry the meaning; the colour and the mark only repeat it (DS-4).
 */

const ICON = { "aria-hidden": true, strokeWidth: 2.6 } as const;

function TrendMark({ trend }: Readonly<{ trend: Trend | null }>): ReactNode {
  if (trend === "better") return <ArrowUp {...ICON} />;
  if (trend === "lower") return <ArrowDown {...ICON} />;
  if (trend === "same") return <Equal {...ICON} />;
  return <History {...ICON} />;
}

type ComparisonProps = { readonly history: ResultHistory; readonly now: Date };

export function RetakeComparison({ history, now }: Readonly<ComparisonProps>): ReactNode {
  const words = comparisonWords(history, now);
  if (words === null) return null;
  return (
    <section className={styles["compare"]} aria-label={RETAKE.region} data-trend={words.trend}>
      <TrendMark trend={words.trend} />
      <p>
        {words.lead === null ? null : <b>{words.lead}:</b>} {words.text}
      </p>
    </section>
  );
}

/** Shown only when the Student may start the Test now; the page decides. */
export function RetakeOffer({ testId }: Readonly<{ testId: string }>): ReactNode {
  return (
    <div className={styles["offer"]}>
      <ButtonLink href={`/tests/${testId}`} className={styles["again"]}>
        {RETAKE.again}
        <ArrowRight {...ICON} />
      </ButtonLink>
      <p>{RETAKE.kept}</p>
    </div>
  );
}
