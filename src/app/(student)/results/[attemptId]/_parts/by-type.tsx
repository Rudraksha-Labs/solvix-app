import type { ReactNode } from "react";

import { WrappedPiece } from "@/components/ui/wrapped-piece";
import { QUESTION_TYPE_NAMES } from "@/lib/test-format";
import type { ReadingResult } from "@/modules/results";

import { RESULT, scoreWords, weakestType } from "../words";
import styles from "./result.module.css";

const percent = (right: number, total: number): string =>
  `${String(total === 0 ? 0 : (right / total) * 100)}%`;

/**
 * A Module Mock's breakdown by Question Type (story 122): each type's score with a meter that
 * fills, and the weakest named. Where the Result did not include it, the breakdown is wrapped,
 * with the Tier it comes with (story 136). An Express Mock has neither.
 */
export function ByType({
  result,
  bandWith,
}: Readonly<{ result: ReadingResult; bandWith: string | null }>): ReactNode {
  if (result.byType === null) {
    if (!result.locked.byType || bandWith === null) return null;
    return (
      <section className={styles["card"]} aria-labelledby="by-type-title">
        <h2 id="by-type-title">{RESULT.byType}</h2>
        <WrappedPiece
          title={RESULT.lockedByType}
          text={`See which kinds of question cost you marks, with ${bandWith}`}
        />
      </section>
    );
  }
  return (
    <section className={styles["card"]} aria-labelledby="by-type-title">
      <h2 id="by-type-title">{RESULT.byType}</h2>
      <ul className={styles["types"]}>
        {result.byType.map((score, index) => (
          <li key={score.type}>
            <span>{QUESTION_TYPE_NAMES[score.type]}</span>
            <span className={styles["typeScore"]}>{scoreWords(score)}</span>
            <span className={styles["meter"]} role="img" aria-label={scoreWords(score)}>
              <i
                className="meter-in"
                style={{ "--w": percent(score.right, score.total), "--i": String(index) }}
              />
            </span>
          </li>
        ))}
      </ul>
      <p className={styles["note"]}>
        Your weakest type here: <b>{weakestType(result.byType)}</b>.
      </p>
    </section>
  );
}
