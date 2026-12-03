import { CircleCheck, CircleX } from "lucide-react";
import type { ReactNode } from "react";

import { dateWords } from "@/lib/time";

import table from "../../consultancies/_parts/consultancies.module.css";
import styles from "./links.module.css";
import { outcomeWords, type DecidedRow } from "./words";

/**
 * The decided links (story 202; prototype: Admin, Consultancy links, "Decided"): newest first,
 * with the decision as a word and an icon (DS-4), who decided, when and what came of it.
 */
export function DecidedList({ rows }: Readonly<{ rows: readonly DecidedRow[] }>): ReactNode {
  if (rows.length === 0) return <p className={table["empty"]}>No link has been decided yet.</p>;
  return (
    <div className={table["box"]}>
      <table className={table["table"]}>
        <caption className={table["hidden"]}>Decided Consultancy links</caption>
        <thead>
          <tr>
            <th scope="col">Student</th>
            <th scope="col">Consultancy</th>
            <th scope="col">Decision</th>
            <th scope="col">Decided by</th>
            <th scope="col">When</th>
            <th scope="col">Outcome</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.linkId}>
              <th scope="row">{row.name}</th>
              <td data-label="Consultancy">{row.consultancy}</td>
              <td data-label="Decision">
                <DecisionPill state={row.state} />
              </td>
              <td data-label="Decided by">{row.decidedBy}</td>
              <td data-label="When">{row.decidedAt === null ? "" : dateWords(row.decidedAt)}</td>
              <td data-label="Outcome" className={table["wrap"]}>
                {outcomeWords(row)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function DecisionPill({ state }: Readonly<{ state: DecidedRow["state"] }>): ReactNode {
  if (state === "approved")
    return (
      <span className={table["state"]} data-kind="ok">
        <CircleCheck aria-hidden="true" strokeWidth={2.4} />
        Approved
      </span>
    );
  return (
    <span className={`${table["state"] ?? ""} ${styles["bad"] ?? ""}`}>
      <CircleX aria-hidden="true" strokeWidth={2.4} />
      Rejected
    </span>
  );
}
