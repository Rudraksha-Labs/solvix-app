import type { ReactNode } from "react";

import { bandText } from "@/lib/forms/band-tables";
import type { MarkingToRead } from "@/modules/marking";

import styles from "./marking.module.css";

/**
 * A Marking's bands side by side (story 250; prototype: Admin, AI Marking, a flagged Marking):
 * each Criterion's band from every marking, then the band given; a Criterion whose first two
 * markings were more than half a band apart says so in words; the task band last. Every band is
 * an estimate (the note under it says so).
 */

const ORDINAL_WORDS = ["First marking", "Second marking", "Third marking"] as const;

export function BandsTable({ marking }: Readonly<{ marking: MarkingToRead }>): ReactNode {
  const heads = marking.runs.map((run) => ORDINAL_WORDS[run.ordinal - 1] ?? "Marking");
  return (
    <div className={styles["tablebox"]}>
      <table className={styles["bands"]}>
        <caption className={styles["hidden"]}>Bands by Criterion</caption>
        <thead>
          <tr>
            <th scope="col">Criterion</th>
            {heads.map((head) => (
              <th key={head} scope="col">
                {head}
              </th>
            ))}
            <th scope="col">Band given</th>
          </tr>
        </thead>
        <tbody>
          {marking.criteria.map((criterion, index) => (
            <CriterionRow key={criterion} marking={marking} index={index} />
          ))}
          <tr className={styles["total"]}>
            <th scope="row">Task band (the average)</th>
            {marking.runs.map((run) => (
              <td key={run.ordinal}>{bandText(run.taskBand)}</td>
            ))}
            <td>
              <b>{bandText(marking.shown)}</b>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

function CriterionRow({
  marking,
  index,
}: Readonly<{ marking: MarkingToRead; index: number }>): ReactNode {
  const bands = marking.runs.map((run) => run.bands[index] ?? 0);
  const name = marking.criteria[index] ?? "";
  const far = marking.disagreed.some((item) => item.criterion === name);
  return (
    <tr data-apart={far ? "true" : undefined}>
      <th scope="row">
        {name}
        {far ? <span className={styles["apart"]}> (more than half a band apart)</span> : null}
      </th>
      {bands.map((band, run) => (
        <td key={run}>{bandText(band)}</td>
      ))}
      <td>
        <b>{bandText(marking.given[index] ?? 0)}</b>
      </td>
    </tr>
  );
}
