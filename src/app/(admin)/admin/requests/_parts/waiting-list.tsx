import { ChevronRight, CircleCheck } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { TierBadge } from "@/components/ui/tier-badge";
import { dateWords } from "@/lib/time";

import styles from "./requests.module.css";
import type { WaitingRow } from "./rows";
import { amountWords, KIND_WORDS } from "./words";

/**
 * The waiting requests (story 203; prototype: Admin, Premium Requests): oldest first, each a card
 * with the Student, when it was sent, the amount, whether it is new, a renewal or an upgrade, and
 * the Tier asked for; the open one is marked. On a phone the list and the open request take turns.
 */
export function WaitingList({
  rows,
  openId,
}: Readonly<{ rows: readonly WaitingRow[]; openId: string | null }>): ReactNode {
  if (rows.length === 0)
    return (
      <p className={styles["empty"]}>
        <CircleCheck aria-hidden="true" strokeWidth={2.4} />
        All done. New requests appear here.
      </p>
    );
  return (
    <ul className={styles["list"]} aria-label="Waiting requests">
      {rows.map((row) => (
        <li key={row.id}>
          <Link
            href={`/admin/requests?open=${row.id}`}
            className={styles["row"]}
            aria-current={row.id === openId ? "true" : undefined}
          >
            <span className={styles["grow"]}>
              <b>{row.name}</b>
              <span className={styles["sub"]}>
                {dateWords(row.sentAt)} · {amountWords(row.amount)}
              </span>
              <span className={styles["kind"]}>{KIND_WORDS[row.kind]}</span>
            </span>
            <TierBadge tier={row.tier} />
            <ChevronRight aria-hidden="true" strokeWidth={2.4} />
          </Link>
        </li>
      ))}
    </ul>
  );
}
