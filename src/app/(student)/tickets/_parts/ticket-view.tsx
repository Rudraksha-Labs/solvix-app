import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { TICKETS_PATH } from "@/lib/forms/support";

import { StatusBadge } from "./status-badge";
import { TicketActions, type TicketActs } from "./ticket-actions";
import styles from "./tickets.module.css";
import { TICKET_WORDS, type ShownMessage, type ShownTicket } from "./words";

/**
 * One ticket (ticket 41; stories 169 to 171 and 271; design system 10.19; prototype: a ticket):
 * its number, what it is about, its status, the title; where it was sent from and the device;
 * the screenshot through a short-lived address; once resolved, when, by whom and the note; the
 * conversation, the Student's at the right, Solvix Support's at the left, events as small lines;
 * then "Add a reply" and "This is fixed" while open, or "Reopen" once resolved. Every Admin's part
 * is signed "Solvix Support" (decision 132). All text is plain text.
 */

function Message({ message }: Readonly<{ message: ShownMessage }>): ReactNode {
  if (message.kind === "event")
    return (
      <li className={styles["ev"]}>
        <span>{message.text}</span>{" "}
        <span className={styles["muted"]}>
          · {message.who}, <time dateTime={message.at}>{message.when}</time>
        </span>
      </li>
    );
  return (
    <li className={styles["msg"]} data-by={message.kind}>
      <div className={styles["bubble"]}>
        <span className={styles["who"]}>
          <b>{message.who}</b>{" "}
          <time className={styles["muted"]} dateTime={message.at}>
            {message.when}
          </time>
        </span>
        <p>{message.text}</p>
      </div>
    </li>
  );
}

function Opened({ ticket }: Readonly<{ ticket: ShownTicket }>): ReactNode {
  return (
    <p className={styles["small"]}>
      Opened <time dateTime={ticket.at}>{ticket.when}</time> on {ticket.from}
      {ticket.screenshotHref === null ? "" : ", with a screenshot"}. {ticket.device}.
    </p>
  );
}

function Resolved({ resolved }: Readonly<{ resolved: NonNullable<ShownTicket["resolved"]> }>) {
  return (
    <div className={styles["resolved"]} role="note">
      <StatusBadge status="resolved" />
      <p>
        <b>{resolved.line}</b>
        {resolved.note === null || resolved.note === "" ? null : ` ${resolved.note}`}
      </p>
    </div>
  );
}

function Head({ ticket }: Readonly<{ ticket: ShownTicket }>): ReactNode {
  return (
    <div className={`${styles["detailHead"] ?? ""} enter`}>
      <span className={styles["top"]}>
        <b className={styles["num"]}>{ticket.number}</b>
        <span>{ticket.subject}</span>
        <StatusBadge status={ticket.status} />
      </span>
      <h1 id="page-title" className={styles["h1"]}>
        {ticket.title}
      </h1>
      <Opened ticket={ticket} />
      {ticket.fromHref === null ? null : (
        <Link href={ticket.fromHref} className={styles["shot"]}>
          {TICKET_WORDS.openResult}
        </Link>
      )}
      {ticket.screenshotHref === null ? null : (
        <a
          href={ticket.screenshotHref}
          className={styles["shot"]}
          target="_blank"
          rel="noopener noreferrer"
        >
          {TICKET_WORDS.screenshot}
        </a>
      )}
    </div>
  );
}

export function TicketView({
  ticket,
  acts,
}: Readonly<{ ticket: ShownTicket; acts: TicketActs }>): ReactNode {
  return (
    <section className={styles["page"]} aria-labelledby="page-title">
      <Link href={TICKETS_PATH} className={styles["back"]}>
        <ArrowLeft aria-hidden="true" strokeWidth={2.4} />
        {TICKET_WORDS.back}
      </Link>
      <Head ticket={ticket} />
      {ticket.resolved === null ? null : <Resolved resolved={ticket.resolved} />}
      <ol className={styles["conv"]} aria-label={TICKET_WORDS.conversation}>
        {ticket.messages.map((message) => (
          <Message key={message.id} message={message} />
        ))}
      </ol>
      <TicketActions ticketId={ticket.id} resolved={ticket.status === "resolved"} acts={acts} />
    </section>
  );
}
