import { CircleCheck, CircleSlash, Clock } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { TierBadge } from "@/components/ui/tier-badge";
import { studentsHref, type StudentsQuery } from "@/lib/forms/students";
import { dateWords } from "@/lib/time";

import table from "../../consultancies/_parts/consultancies.module.css";
import styles from "./list.module.css";
import {
  accountWords,
  daysLeftWords,
  linkWords,
  type LinkFact,
  type StudentRowShown,
} from "./list-words";

/**
 * The Students list (story 182; prototype: Admin, Students): name, email, Tier (with "Trial" and
 * the days left), Premium Period end, Consultancy and the state of its link, joined date and the
 * account, in words. A table from 1100 px; on a phone each Student is a plain block (13.2).
 */

/** The admin status pill: a word and an icon, never colour alone (DS-4). */
export function StatePill({
  kind,
  children,
}: Readonly<{ kind: "ok" | "wait" | "off"; children: ReactNode }>): ReactNode {
  const Icon = kind === "ok" ? CircleCheck : kind === "wait" ? Clock : CircleSlash;
  return (
    <span className={table["state"]} data-kind={kind}>
      <Icon aria-hidden="true" strokeWidth={2.4} />
      {children}
    </span>
  );
}

function TierCell({ row, now }: Readonly<{ row: StudentRowShown; now: Date }>): ReactNode {
  return (
    <span className={styles["tierCell"]}>
      <TierBadge tier={row.tier} />
      {row.tier.trial && row.endsAt !== null ? (
        <span className={styles["sub"]}>{daysLeftWords(row.endsAt, now)}</span>
      ) : null}
    </span>
  );
}

function LinkCell({ link }: Readonly<{ link: LinkFact | null }>): ReactNode {
  if (link === null) return <span className={styles["sub"]}>None</span>;
  return (
    <span className={styles["linkCell"]}>
      <StatePill kind={link.state === "approved" ? "ok" : "wait"}>{linkWords(link)}</StatePill>
      <span className={styles["sub"]}>{link.consultancy}</span>
    </span>
  );
}

function Row({ row, now }: Readonly<{ row: StudentRowShown; now: Date }>): ReactNode {
  const paidEnd = !row.tier.trial && row.endsAt !== null ? dateWords(row.endsAt) : null;
  return (
    <tr>
      <th scope="row">
        <Link href={`/admin/students/${row.id}`} className={styles["name"]}>
          {row.name}
        </Link>
      </th>
      <td data-label="Email" className={styles["email"]}>
        {row.email}
      </td>
      <td data-label="Tier">
        <TierCell row={row} now={now} />
      </td>
      <td data-label="Premium Period ends">
        {paidEnd ?? <span className={styles["sub"]}>None</span>}
      </td>
      <td data-label="Consultancy Link">
        <LinkCell link={row.link} />
      </td>
      <td data-label="Joined">{dateWords(row.joinedAt)}</td>
      <td data-label="Account">
        <span className={styles["linkCell"]}>
          <StatePill kind={row.active ? "ok" : "off"}>{accountWords(row.active)}</StatePill>
        </span>
      </td>
    </tr>
  );
}

export function StudentsTable({
  rows,
  now,
  empty,
}: Readonly<{ rows: readonly StudentRowShown[]; now: Date; empty: string }>): ReactNode {
  if (rows.length === 0) return <p className={table["empty"]}>{empty}</p>;
  return (
    <div className={table["box"]}>
      <table className={table["table"]}>
        <caption className={table["hidden"]}>Students</caption>
        <thead>
          <tr>
            <th scope="col">Name</th>
            <th scope="col">Email</th>
            <th scope="col">Tier</th>
            <th scope="col">Premium Period ends</th>
            <th scope="col">Consultancy Link</th>
            <th scope="col">Joined</th>
            <th scope="col">Account</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <Row key={row.id} row={row} now={now} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** "Previous" and "Next" through the pages, each keeping the search and the filters. */
export function Pager({
  query,
  page,
  pages,
}: Readonly<{ query: StudentsQuery; page: number; pages: number }>): ReactNode {
  if (pages <= 1) return null;
  return (
    <nav className={styles["pager"]} aria-label="Pages of Students">
      <p>
        Page {page} of {pages}
      </p>
      <span>
        {page > 1 ? (
          <Link className={styles["link"]} href={studentsHref({ ...query, page: page - 1 })}>
            Previous
          </Link>
        ) : null}
        {page < pages ? (
          <Link className={styles["link"]} href={studentsHref({ ...query, page: page + 1 })}>
            Next
          </Link>
        ) : null}
      </span>
    </nav>
  );
}
