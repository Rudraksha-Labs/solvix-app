import { ArrowLeft, Clock, ExternalLink, FileText, Lock } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { BrowserImage } from "@/components/ui/browser-image";
import { TierBadge } from "@/components/ui/tier-badge";
import { dateWords, whenWords } from "@/lib/time";

import { DecidePanel } from "./decide-panel";
import styles from "./requests.module.css";
import type { OpenRequest } from "./rows";
import { amountWords, askWords, KIND_WORDS } from "./words";

/**
 * One waiting request, opened (story 204; prototype: Admin, Premium Requests, one open): the
 * Student's details, the Tier they are on now, what they sent and their earlier requests beside
 * the proof of payment, shown full size and private to Admins; then approving or rejecting it.
 */
export function RequestDetail({
  request,
  now,
}: Readonly<{ request: OpenRequest; now: Date }>): ReactNode {
  return (
    <article className={styles["detail"]} aria-labelledby="rq-h">
      <Link href="/admin/requests" className={styles["back"]}>
        <ArrowLeft aria-hidden="true" strokeWidth={2.4} />
        All waiting requests
      </Link>
      <div className={styles["detailHead"]}>
        <h2 id="rq-h">
          {request.name} {askWords(request.kind, "")}
          <TierBadge tier={request.tier} />
        </h2>
        {request.kind === "new" ? null : (
          <span className={styles["tag"]}>{KIND_WORDS[request.kind]}</span>
        )}
        <span className={styles["state"]} data-kind="wait">
          <Clock aria-hidden="true" strokeWidth={2.4} />
          Waiting
        </span>
      </div>
      <div className={styles["two"]}>
        <Facts request={request} now={now} />
        <Proof request={request} />
      </div>
      <DecidePanel request={request} now={now} />
    </article>
  );
}

function TierNow({ tierNow }: Readonly<{ tierNow: OpenRequest["tierNow"] }>): ReactNode {
  return (
    <span className={styles["tierNow"]}>
      <TierBadge tier={tierNow} />
      {tierNow.endsAt === null ? null : <span>until {dateWords(tierNow.endsAt)}</span>}
    </span>
  );
}

function Who({ request }: Readonly<{ request: OpenRequest }>): ReactNode {
  return (
    <>
      <div>
        <dt>Student</dt>
        <dd>
          <Link href={`/admin/students/${request.studentId}`}>{request.name}</Link>
        </dd>
      </div>
      <div>
        <dt>Email</dt>
        <dd>{request.email}</dd>
      </div>
      <div>
        <dt>Consultancy</dt>
        <dd>{request.consultancy ?? <span className={styles["muted"]}>None</span>}</dd>
      </div>
      <div>
        <dt>Tier now</dt>
        <dd>
          <TierNow tierNow={request.tierNow} />
        </dd>
      </div>
    </>
  );
}

function Earlier({ earlier }: Readonly<{ earlier: readonly string[] }>): ReactNode {
  if (earlier.length === 0)
    return <span className={styles["muted"]}>None: this is their first</span>;
  return (
    <ul className={styles["earlier"]}>
      {earlier.map((line, index) => (
        <li key={index}>{line}</li>
      ))}
    </ul>
  );
}

function Facts({ request, now }: Readonly<{ request: OpenRequest; now: Date }>): ReactNode {
  return (
    <dl className={styles["dl"]}>
      <Who request={request} />
      <div>
        <dt>Sent</dt>
        <dd>{whenWords(request.sentAt, now)}</dd>
      </div>
      <div>
        <dt>Amount asked</dt>
        <dd>{amountWords(request.amount)}</dd>
      </div>
      <div>
        <dt>Student&apos;s note</dt>
        <dd className={styles["note"]}>
          {request.note ?? <span className={styles["muted"]}>No note</span>}
        </dd>
      </div>
      <div>
        <dt>Earlier requests</dt>
        <dd>
          <Earlier earlier={request.earlier} />
        </dd>
      </div>
    </dl>
  );
}

/** The proof full size (a picture), or a PDF opened in its own tab; private to Admins. */
function Proof({ request }: Readonly<{ request: OpenRequest }>): ReactNode {
  const { proof } = request;
  return (
    <figure className={styles["proof"]}>
      <figcaption>
        <b>Proof of payment</b>
        <a href={proof.href} target="_blank" rel="noopener noreferrer" className={styles["open"]}>
          <ExternalLink aria-hidden="true" strokeWidth={2.4} />
          {proof.picture ? "View larger" : "Open the PDF"}
        </a>
      </figcaption>
      {proof.picture ? (
        <BrowserImage
          src={proof.href}
          alt={`Proof of payment from ${request.name}`}
          unoptimized
          width={600}
          height={800}
          className={styles["picture"]}
        />
      ) : (
        <p className={styles["pdf"]}>
          <FileText aria-hidden="true" strokeWidth={2} />A PDF. Open it to check the amount and the
          reference.
        </p>
      )}
      <p className={styles["private"]}>
        <Lock aria-hidden="true" strokeWidth={2.4} />
        Private: only Admins and the Student can open it.
      </p>
    </figure>
  );
}
