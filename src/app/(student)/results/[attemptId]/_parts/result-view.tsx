import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { RESULT } from "../words";
import { ByType } from "./by-type";
import { ResultAnswers } from "./result-answers";
import { ResultHero } from "./result-hero";
import styles from "./result.module.css";
import type { ResultShown } from "./shown";

/**
 * A Reading or Listening Result (ticket 23; spec, What a Result shows, by Tier and kind): the
 * hero, then on a Module Mock the breakdown by Question Type before the answers, and on an
 * Express Mock the answers alone. In the Module's colour; right and wrong only here (DS-10).
 */
export function ResultView({ shown }: Readonly<{ shown: ResultShown }>): ReactNode {
  const { result, comesWith } = shown;
  return (
    <div className={styles["page"]}>
      <Link className={styles["back"]} href="/results">
        <ChevronLeft aria-hidden="true" strokeWidth={2.4} />
        {RESULT.back}
      </Link>
      <div className={styles["result"]} data-m={result.module}>
        <ResultHero shown={shown} />
        <ByType result={result} bandWith={comesWith.band} />
        <ResultAnswers result={result} explanationsWith={comesWith.explanations} />
      </div>
    </div>
  );
}
