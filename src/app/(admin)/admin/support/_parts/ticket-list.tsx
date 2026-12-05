import { CircleCheck } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { StatusBadge } from "../../../../(student)/tickets/_parts/status-badge";
import type { SupportRowShown } from "./load";
import styles from "./support.module.css";
import { SUPPORT_WORDS } from "./words";

/**
 * One ticket as a row (story 253; prototype: Admin, Support `.as-row`): the number and the
 * Student, the status as a word and a shape, the title, then what it is about, where it was sent
 * from and its age. All text is plain text.
 */
export function TicketRow({
  row,
  current,
}: Readonly<{ row: SupportRowShown; current: boolean }>): ReactNode {
  return (
    <Link href={row.href} className={styles["row"]} aria-current={current ? "true" : undefined}>
      <span className={styles["who"]}>
        <span className={styles["num"]}>{row.number}</span> · {row.student}
      </span>
      <StatusBadge status={row.status} />
      <span className={styles["title"]}>{row.title}</span>
      <span className={styles["meta"]}>
        <span>{row.subject}</span>
        <span>{row.from}</span>
        <span>{row.age}</span>
      </span>
    </Link>
  );
}

/**
 * The tickets (story 253): Open and In progress oldest first, then resolved ones newest first;
 * the open one marked; a calm line when nothing matches.
 */
export function TicketList({
  rows,
  openId,
  filtered,
}: Readonly<{
  rows: readonly SupportRowShown[];
  openId: string | null;
  filtered: boolean;
}>): ReactNode {
  if (rows.length === 0)
    return (
      <p className={styles["empty"]}>
        <CircleCheck aria-hidden="true" strokeWidth={2.4} />
        {filtered ? SUPPORT_WORDS.noneMatch : SUPPORT_WORDS.noneYet}
      </p>
    );
  return (
    <ul className={styles["list"]} aria-label="Tickets">
      {rows.map((row) => (
        <li key={row.id}>
          <TicketRow row={row} current={row.id === openId} />
        </li>
      ))}
    </ul>
  );
}
