import { Check, CircleDashed, Clock, X } from "lucide-react";
import type { ReactNode } from "react";

import type { RequestState } from "@/lib/forms/premium";

import type { EarlierRow } from "../../_parts/request-view";
import styles from "./request.module.css";

/** Each outcome's shape beside its words (DS-4: never colour alone). */
const SHAPES = { waiting: Clock, approved: Check, rejected: X, cancelled: CircleDashed } as const;

export function StatePill({
  state,
  words,
}: Readonly<{ state: RequestState; words: string }>): ReactNode {
  const Shape = SHAPES[state];
  return (
    <span className={styles["state"]} data-state={state}>
      <Shape aria-hidden="true" strokeWidth={3} />
      {words}
    </span>
  );
}

/** Earlier requests, newest first, with their outcome and a refusal's reason (story 157). */
export function EarlierRequests({ rows }: Readonly<{ rows: readonly EarlierRow[] }>): ReactNode {
  if (rows.length === 0) return null;
  return (
    <section className={styles["card"]} aria-labelledby="earlier-requests">
      <h2 id="earlier-requests">Earlier requests</h2>
      <ul className={styles["earlier"]}>
        {rows.map((row) => (
          <li key={row.id}>
            <div className={styles["earlierHead"]}>
              <b>
                {row.tierName} · {row.kind}
              </b>
              <StatePill state={row.state} words={row.stateWords} />
            </div>
            <span className={styles["muted"]}>
              Sent {row.sent} · {row.amount}
            </span>
            {row.reason === null ? null : <span>The reason: {row.reason}</span>}
          </li>
        ))}
      </ul>
    </section>
  );
}
