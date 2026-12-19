import { CircleCheck } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { TierBadge } from "@/components/ui/tier-badge";
import { dateWords } from "@/lib/time";

import { CardOpening } from "./card-opening";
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
 * from "See N more" (MoreWaiting, in the page head), with no "Waiting" heading over them
 * (owner, 6 and 8 December 2026). A card opens its request in a
 * pop-up of its own, with Approve and Reject.
 */
export function WaitingList({
  rows,
  openId,
}: Readonly<{ rows: readonly WaitingRow[]; openId: string | null }>): ReactNode {
  return (
    <section className={styles["section"]} aria-label="Waiting">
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

/**
 * "See N more" for the waiting requests past the six oldest, in the page head's row at the top
 * right (owner, 8 December 2026); nothing when every request already shows.
 */
export function MoreWaiting({
  rows,
  openId,
}: Readonly<{ rows: readonly WaitingRow[]; openId: string | null }>): ReactNode {
  const others = rows.slice(SHOWN_FIRST);
  if (others.length === 0) return null;
  return (
    <OthersPopup count={others.length}>
      <Cards rows={others} openId={openId} label="Other waiting requests" />
    </OthersPopup>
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
            scroll={false}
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
            <CardOpening />
          </Link>
        </li>
      ))}
    </ul>
  );
}
