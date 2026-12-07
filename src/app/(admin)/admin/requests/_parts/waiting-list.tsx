import { ChevronRight, CircleCheck } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { TierBadge } from "@/components/ui/tier-badge";
import { dateWords } from "@/lib/time";

import styles from "./requests.module.css";
import type { WaitingRow } from "./rows";
import { OthersPopup } from "./others-popup";
import { amountWords, KIND_WORDS } from "./words";

/** How many waiting requests show on the page: two rows of cards on a computer. */
export const SHOWN_FIRST = 6;

/**
 * The waiting requests (story 203; prototype: Admin, Premium Requests): oldest first, each a card
 * with the Student, when it was sent, the amount, whether it is new, a renewal or an upgrade, and
 * the Tier asked for; the open one is marked. The six oldest show; the others open in a pop-up
 * from "See N more" at the top right (owner, 6 December 2026). A card opens its request in a
 * pop-up of its own, with Approve and Reject.
 */
export function WaitingList({
  rows,
  openId,
}: Readonly<{ rows: readonly WaitingRow[]; openId: string | null }>): ReactNode {
  const others = rows.slice(SHOWN_FIRST);
  return (
    <section className={styles["section"]} aria-labelledby="rq-wait">
      <div className={styles["sectionHead"]}>
        <h2 id="rq-wait">Waiting</h2>
        {others.length === 0 ? null : (
          <OthersPopup count={others.length}>
            <Cards rows={others} openId={openId} label="Other waiting requests" />
          </OthersPopup>
        )}
      </div>
      {rows.length === 0 ? (
        <p className={styles["empty"]}>
          <CircleCheck aria-hidden="true" strokeWidth={2.4} />
          All done. New requests appear here.
        </p>
      ) : (
        <Cards rows={rows.slice(0, SHOWN_FIRST)} openId={openId} label="Waiting requests" />
      )}
    </section>
  );
}

type CardsProps = {
  readonly rows: readonly WaitingRow[];
  readonly openId: string | null;
  readonly label: string;
};

function Cards({ rows, openId, label }: CardsProps): ReactNode {
  return (
    <ul className={styles["list"]} aria-label={label}>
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
