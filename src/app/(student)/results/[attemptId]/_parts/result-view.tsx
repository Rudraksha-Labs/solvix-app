import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { RESULT } from "../words";
import { ByType } from "./by-type";
import { ResultAnswers } from "./result-answers";
import { ResultDiagrams } from "./result-diagrams";
import { ResultHero } from "./result-hero";
import styles from "./result.module.css";
import type { ResultShown } from "./shown";

/**
 * A Reading or Listening Result (ticket 23; spec, What a Result shows, by Tier and kind): the
 * hero, then on a Module Mock the breakdown by Question Type before the answers, and on an
 * Express Mock the answers alone. In the Module's colour; right and wrong only here (DS-10).
 */
type ViewProps = {
  readonly shown: ResultShown;
  /** What leads the page: the link back to all Results unless given (an Admin's preview, ticket 29). */
  readonly top?: ReactNode;
  /** A retake's comparison with last time, first, and its offer to take it again, last (ticket 35). */
  readonly retake?: { readonly lead: ReactNode; readonly end: ReactNode };
};

export function ResultView({ shown, top, retake }: Readonly<ViewProps>): ReactNode {
  const { result, comesWith } = shown;
  return (
    <div className={styles["page"]}>
      {top ?? (
        <Link className={styles["back"]} href="/results">
          <ChevronLeft aria-hidden="true" strokeWidth={2.4} />
          {RESULT.back}
        </Link>
      )}
      <div className={styles["result"]} data-m={result.module}>
        {retake?.lead}
        <ResultHero shown={shown} preview={top !== undefined} />
        <ByType result={result} bandWith={comesWith.band} />
        <ResultDiagrams diagrams={shown.diagrams ?? []} />
        <ResultAnswers result={result} explanationsWith={comesWith.explanations} />
        {retake?.end}
      </div>
    </div>
  );
}
