import { CircleCheck, CircleX } from "lucide-react";
import type { ReactNode } from "react";

import { TierBadge } from "@/components/ui/tier-badge";
import { dateWords } from "@/lib/time";

import table from "../../consultancies/_parts/consultancies.module.css";
import styles from "./requests.module.css";
import type { DecidedRow } from "./rows";

/**
 * The decided requests (story 207; prototype: Admin, Premium Requests, "Decided"): newest first,
 * with the decision as a word and an icon (DS-4), who decided, when, and the reason or the
 * Premium Period given.
 */
export function DecidedList({ rows }: Readonly<{ rows: readonly DecidedRow[] }>): ReactNode {
  if (rows.length === 0) return <p className={table["empty"]}>No request has been decided yet.</p>;
  return (
    <div className={table["box"]}>
      <table className={table["table"]}>
        <caption className={table["hidden"]}>Decided Premium Requests</caption>
        <thead>
          <tr>
            <th scope="col">Student</th>
            <th scope="col">Tier</th>
            <th scope="col">Decision</th>
            <th scope="col">Decided by</th>
            <th scope="col">When</th>
            <th scope="col">Reason or Premium Period</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id}>
              <th scope="row">{row.name}</th>
              <td data-label="Tier">
                <TierBadge tier={row.tier} />
              </td>
              <td data-label="Decision">
                <Decision state={row.state} />
              </td>
              <td data-label="Decided by">{row.decidedBy}</td>
              <td data-label="When">{row.decidedAt === null ? "" : dateWords(row.decidedAt)}</td>
              <td data-label="Reason or Premium Period" className={table["wrap"]}>
                {row.outcome}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Decision({ state }: Readonly<{ state: DecidedRow["state"] }>): ReactNode {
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
