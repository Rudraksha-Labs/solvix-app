import { ArrowRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { dateWords } from "@/lib/time";
import type { StudentAccount } from "@/modules/accounts";

import table from "../../consultancies/_parts/consultancies.module.css";
import type { StudentFacts } from "./student";
import { StatePill } from "./students-table";
import { EndTrialButton, StartTrialButton } from "./trial-buttons";
import { linkStateWords, trialWords } from "./student-words";
import styles from "./student.module.css";

/**
 * A Student's details and their Consultancy Link and Trial (stories 184 and 187; prototype: One
 * Student): the email, joined date and Attempts; the link's state, its Consultancy, the code
 * entered and who approved it; the Trial in words, with "End the Trial early" while it runs or
 * "Start a Trial" for a linked Student on the free Tier who never had one.
 */

export function DetailsCard({
  account,
  attempts,
}: Readonly<{ account: StudentAccount; attempts: number }>): ReactNode {
  return (
    <section className={styles["card"]} aria-labelledby="st-details">
      <h2 id="st-details">Details</h2>
      <dl className={styles["dl"]}>
        <div>
          <dt>Email</dt>
          <dd>
            <span className={styles["cut"]} title={account.email}>
              {account.email}
            </span>
          </dd>
        </div>
        <div>
          <dt>Email confirmed</dt>
          <dd>{account.confirmed ? "Yes" : "Not yet"}</dd>
        </div>
        <div>
          <dt>Joined</dt>
          <dd>{dateWords(account.joinedAt)}</dd>
        </div>
        <div>
          <dt>Attempts</dt>
          <dd className={table["number"]}>{attempts}</dd>
        </div>
      </dl>
    </section>
  );
}

type CardProps = {
  readonly account: StudentAccount;
  readonly facts: StudentFacts;
  readonly paying: boolean;
  readonly freeTier: string;
};

function LinkRows({ facts }: Readonly<{ facts: StudentFacts }>): ReactNode {
  const { link } = facts;
  if (link === null)
    return (
      <div>
        <dt>Consultancy Link</dt>
        <dd>None</dd>
      </div>
    );
  return (
    <>
      <div>
        <dt>Consultancy Link</dt>
        <dd>
          <StatePill kind={pillOf(link.state)}>{linkStateWords(link.state)}</StatePill>
        </dd>
      </div>
      <div>
        <dt>Consultancy</dt>
        <dd>{link.consultancy}</dd>
      </div>
      <div>
        <dt>Partner Code</dt>
        <dd>
          <span className={table["code"]}>{link.partnerCode}</span>
        </dd>
      </div>
      <div>
        <dt>{link.state === "waiting" ? "Sent" : "Decided"}</dt>
        <dd>{decidedWords(link)}</dd>
      </div>
      {link.state === "rejected" && link.reason !== null ? (
        <div>
          <dt>Reason</dt>
          <dd className={table["wrap"]}>{link.reason}</dd>
        </div>
      ) : null}
    </>
  );
}

function pillOf(state: NonNullable<StudentFacts["link"]>["state"]): "ok" | "wait" | "off" {
  if (state === "approved") return "ok";
  return state === "waiting" ? "wait" : "off";
}

function decidedWords(link: NonNullable<StudentFacts["link"]>): string {
  if (link.state === "waiting" || link.decidedAt === null) return dateWords(link.askedAt);
  const by = link.decidedByName === null ? "" : ` by ${link.decidedByName}`;
  return `${dateWords(link.decidedAt)}${by}`;
}

function WaitingLink(): ReactNode {
  return (
    <Link className={styles["more"]} href="/admin/links">
      Open Consultancy links
      <ArrowRight aria-hidden="true" strokeWidth={2.4} />
    </Link>
  );
}

function TrialActs({ account, facts, freeTier }: Readonly<Omit<CardProps, "paying">>): ReactNode {
  const student = { id: account.id, name: account.name };
  const running = facts.trial?.running === true ? facts.trial : null;
  const waiting = facts.link?.state === "waiting";
  if (running === null && !facts.mayStartTrial && !waiting) return null;
  return (
    <div className={styles["acts"]}>
      {running === null ? null : (
        <EndTrialButton student={student} tierName={running.tierName} freeTier={freeTier} />
      )}
      {facts.mayStartTrial ? (
        <StartTrialButton student={student} terms={facts.trialTerms} freeTier={freeTier} />
      ) : null}
      {waiting ? <WaitingLink /> : null}
    </div>
  );
}

export function LinkCard({ account, facts, paying, freeTier }: CardProps): ReactNode {
  const now = new Date();
  const link = facts.link?.state ?? null;
  return (
    <section className={styles["card"]} aria-labelledby="st-link">
      <h2 id="st-link">Consultancy Link and Trial</h2>
      <dl className={styles["dl"]}>
        <LinkRows facts={facts} />
        <div>
          <dt>Trial</dt>
          <dd>{trialWords(facts.trial, { link, paying, now })}</dd>
        </div>
      </dl>
      <TrialActs account={account} facts={facts} freeTier={freeTier} />
    </section>
  );
}
