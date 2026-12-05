import type { ReactNode } from "react";

import { TierBadge } from "@/components/ui/tier-badge";
import { dateWords } from "@/lib/time";

import table from "../../consultancies/_parts/consultancies.module.css";
import type { PeriodRow } from "./premium";
import styles from "./student.module.css";

/**
 * A Student's Premium Periods (story 184; prototype: One Student, "Premium Periods"): the latest
 * first, with the Tier, the dates, who turned it on and the note or the request it came from.
 */
function PeriodsTable({ periods }: Readonly<{ periods: readonly PeriodRow[] }>): ReactNode {
  return (
    <div className={table["box"]}>
      <table className={table["table"]}>
        <caption className={table["hidden"]}>Premium Periods</caption>
        <thead>
          <tr>
            <th scope="col">Tier</th>
            <th scope="col">From</th>
            <th scope="col">To</th>
            <th scope="col">Turned on by</th>
            <th scope="col">Note</th>
          </tr>
        </thead>
        <tbody>
          {periods.map((period) => (
            <tr key={period.id}>
              <th scope="row">
                <TierBadge tier={period.tier} />
              </th>
              <td data-label="From">{dateWords(period.startsAt)}</td>
              <td data-label="To">{dateWords(period.endsAt)}</td>
              <td data-label="Turned on by">{period.by}</td>
              <td data-label="Note" className={table["wrap"]}>
                {period.note}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function PeriodsCard({ periods }: Readonly<{ periods: readonly PeriodRow[] }>): ReactNode {
  return (
    <section className={styles["card"]} aria-labelledby="st-periods">
      <h2 id="st-periods">Premium Periods</h2>
      {periods.length === 0 ? (
        <p className={table["empty"]}>
          This Student has never had Premium. A Trial is not a Premium Period.
        </p>
      ) : (
        <PeriodsTable periods={periods} />
      )}
    </section>
  );
}
