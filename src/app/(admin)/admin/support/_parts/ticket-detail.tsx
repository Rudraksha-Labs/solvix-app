import { ArrowLeft, ExternalLink, Lock } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { BrowserImage } from "@/components/ui/browser-image";

import { StatusBadge } from "../../../../(student)/tickets/_parts/status-badge";
import type { MessageShown, TicketShown } from "./load";
import styles from "./support.module.css";
import { TicketActions } from "./ticket-actions";
import { SUPPORT_WORDS } from "./words";

/**
 * One ticket, opened (stories 254 to 256; prototype: Admin, Support, one ticket open): the
 * Student with a way to their page, what it is about, where it was sent from with a way to the
 * Test in the Question Bank, the device, when it was opened, the screenshot (private, through a
 * short-lived address, larger in its own tab), the conversation with which Admin did each thing,
 * then replying and changing the status. All text is plain text.
 */

function Message({ message }: Readonly<{ message: MessageShown }>): ReactNode {
  if (message.kind === "event")
    return (
      <li className={styles["ev"]}>
        <span>{message.text}</span>{" "}
        <span className={styles["sub"]}>
          · {message.who}, <time dateTime={message.at}>{message.when}</time>
        </span>
      </li>
    );
  return (
    <li className={styles["msg"]} data-by={message.kind}>
      <div className={styles["bubble"]}>
        <span className={styles["whoLine"]}>
          <b>{message.who}</b>
          {message.kind === "admin" ? " (Admin)" : ""}{" "}
          <time className={styles["sub"]} dateTime={message.at}>
            {message.when}
          </time>
        </span>
        <p>{message.text}</p>
      </div>
    </li>
  );
}

function Fact({ term, children }: Readonly<{ term: string; children: ReactNode }>): ReactNode {
  return (
    <div>
      <dt>{term}</dt>
      <dd>{children}</dd>
    </div>
  );
}

function Facts({ ticket }: Readonly<{ ticket: TicketShown }>): ReactNode {
  return (
    <dl className={styles["dl"]}>
      <Fact term="Student">
        <Link href={`/admin/students/${ticket.student.id}`}>{ticket.student.name}</Link>
        <span className={styles["sub"]}>{ticket.student.email}</span>
      </Fact>
      <Fact term="About">{ticket.subject}</Fact>
      <Fact term="Sent from">
        <span>{ticket.from}</span>
        {ticket.testHref === null ? null : (
          <Link href={ticket.testHref}>{SUPPORT_WORDS.openTest}</Link>
        )}
      </Fact>
      <Fact term="Device">{ticket.device}</Fact>
      <Fact term="Opened">{ticket.opened}</Fact>
    </dl>
  );
}

function Screenshot({ href, student }: Readonly<{ href: string; student: string }>): ReactNode {
  return (
    <figure className={styles["shot"]}>
      <figcaption>
        <b>{SUPPORT_WORDS.screenshot}</b>
        <a href={href} target="_blank" rel="noopener noreferrer" className={styles["open"]}>
          <ExternalLink aria-hidden="true" strokeWidth={2.4} />
          {SUPPORT_WORDS.viewLarger}
        </a>
      </figcaption>
      <a href={href} target="_blank" rel="noopener noreferrer" className={styles["shotLink"]}>
        <BrowserImage
          src={href}
          alt={`Screenshot from ${student}`}
          unoptimized
          width={360}
          height={640}
          className={styles["picture"]}
        />
      </a>
      <p className={styles["private"]}>
        <Lock aria-hidden="true" strokeWidth={2.4} />
        {SUPPORT_WORDS.privateShot}
      </p>
    </figure>
  );
}

export function TicketDetail({ ticket }: Readonly<{ ticket: TicketShown }>): ReactNode {
  return (
    <article className={styles["detail"]} aria-labelledby="sp-h">
      <Link href={ticket.listHref} className={styles["back"]}>
        <ArrowLeft aria-hidden="true" strokeWidth={2.4} />
        {SUPPORT_WORDS.allTickets}
      </Link>
      <div className={styles["detailHead"]}>
        <h2 id="sp-h">
          <span className={styles["num"]}>{ticket.numberText}</span> {ticket.title}
        </h2>
        <StatusBadge status={ticket.status} />
      </div>
      <Facts ticket={ticket} />
      {ticket.screenshotHref === null ? null : (
        <Screenshot href={ticket.screenshotHref} student={ticket.student.name} />
      )}
      <ol className={styles["conv"]} aria-label={SUPPORT_WORDS.conversation}>
        {ticket.messages.map((message) => (
          <Message key={message.id} message={message} />
        ))}
      </ol>
      <TicketActions
        ticket={{
          ...{ id: ticket.id, number: ticket.number, numberText: ticket.numberText },
          ...{ status: ticket.status, student: ticket.student.name, resolved: ticket.resolved },
        }}
      />
    </article>
  );
}
