import { ChevronRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { staggerStyle } from "@/lib/motion";

import { ReportAgain } from "./report-again";
import { StatusBadge } from "./status-badge";
import styles from "./tickets.module.css";
import { introWords, TICKET_WORDS, type ShownRow } from "./words";

/**
 * My tickets (ticket 41; story 169; design system 10.19; prototype: My tickets): the Student's
 * tickets newest first, each with its number, what it is about, when it was sent, its title, the
 * last thing said and its status as a word and a shape; a kind empty state saying where the Help
 * button is.
 */

function Row({ row, index }: Readonly<{ row: ShownRow; index: number }>): ReactNode {
  return (
    <li className="enter" style={staggerStyle(index + 1)}>
      <Link
        href={row.href}
        className={styles["row"]}
        data-resolved={row.status === "resolved" ? "true" : undefined}
      >
        <span className={styles["main"]}>
          <span className={styles["top"]}>
            <b className={styles["num"]}>{row.number}</b>
            <span>{row.subject}</span>
            <time dateTime={row.at}>{row.when}</time>
          </span>
          <b className={styles["title"]}>{row.title}</b>
          <span className={styles["last"]}>
            <span className={styles["muted"]}>{row.last.who}:</span> {row.last.text}
          </span>
        </span>
        <StatusBadge status={row.status} />
        <ChevronRight className={styles["chev"]} aria-hidden="true" strokeWidth={2.4} />
      </Link>
    </li>
  );
}

function Empty(): ReactNode {
  return (
    <section className={`${styles["empty"] ?? ""} enter`} style={staggerStyle(1)}>
      <h2>{TICKET_WORDS.emptyTitle}</h2>
      <p>{TICKET_WORDS.emptyText}</p>
    </section>
  );
}

export function TicketsList({ rows }: Readonly<{ rows: readonly ShownRow[] }>): ReactNode {
  return (
    <section className={styles["page"]} aria-labelledby="page-title">
      <div className={`${styles["head"] ?? ""} enter`}>
        <div>
          <h1 id="page-title">{TICKET_WORDS.title}</h1>
          <p>{introWords(rows)}</p>
        </div>
        <ReportAgain />
      </div>
      {rows.length === 0 ? (
        <Empty />
      ) : (
        <ol className={styles["list"]} aria-label="Your tickets, newest first">
          {rows.map((row, index) => (
            <Row key={row.id} row={row} index={index} />
          ))}
        </ol>
      )}
    </section>
  );
}
