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
  linkPillWords,
  linkWords,
  type LinkFact,
  type StudentRowShown,
} from "./list-words";

/**
 * The Students list (story 182; prototype: Admin, Students): name, email, Tier (on a Trial, the
 * Trial badge alone; owner, 6 December 2026), Premium Period end, Consultancy and the state of its link, joined date and the
 * account, in words. A table from 1100 px; on a phone each Student is a plain block (13.2).
 */

/** The admin status pill: a word and an icon, never colour alone (DS-4). */
export function StatePill({
  kind,
  label,
  children,
}: Readonly<{ kind: "ok" | "wait" | "off"; label?: string; children: ReactNode }>): ReactNode {
  const Icon = kind === "ok" ? CircleCheck : kind === "wait" ? Clock : CircleSlash;
  const named = label === undefined ? {} : { "aria-label": label, title: label, role: "img" };
  return (
    <span className={table["state"]} data-kind={kind} {...named}>
      <Icon aria-hidden="true" strokeWidth={2.4} />
      {children}
    </span>
  );
}

function LinkCell({ link }: Readonly<{ link: LinkFact | null }>): ReactNode {
  if (link === null) return <span className={styles["sub"]}>None</span>;
  return (
    <span className={styles["linkCell"]}>
      <StatePill kind={link.state === "approved" ? "ok" : "wait"} label={linkWords(link)}>
        {linkPillWords(link)}
      </StatePill>
      <span className={`${styles["sub"] ?? ""} ${styles["cut"] ?? ""}`} title={link.consultancy}>
        {link.consultancy}
      </span>
    </span>
  );
}

function Row({ row }: Readonly<{ row: StudentRowShown }>): ReactNode {
  const paidEnd = !row.tier.trial && row.endsAt !== null ? dateWords(row.endsAt) : null;
  return (
    <tr>
      <th scope="row">
        <Link href={`/admin/students/${row.id}`} className={styles["name"]}>
          {row.name}
        </Link>
      </th>
      <td data-label="Email" className={styles["shrink"]}>
        <span className={`${styles["email"] ?? ""} ${styles["cut"] ?? ""}`} title={row.email}>
          {row.email}
        </span>
      </td>
      <td data-label="Tier">
        <TierBadge tier={row.tier} />
      </td>
      <td data-label="Premium ends" className={styles["date"]}>
        {paidEnd ?? <span className={styles["sub"]}>None</span>}
      </td>
      <td data-label="Consultancy Link" className={styles["shrink"]}>
        <LinkCell link={row.link} />
      </td>
      <td data-label="Joined" className={styles["date"]}>
        {dateWords(row.joinedAt)}
      </td>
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
  empty,
}: Readonly<{ rows: readonly StudentRowShown[]; empty: string }>): ReactNode {
  if (rows.length === 0) return <p className={table["empty"]}>{empty}</p>;
  return (
    <div className={`${table["box"] ?? ""} ${styles["box"] ?? ""}`}>
      <table className={table["table"]}>
        <caption className={table["hidden"]}>Students</caption>
        <thead className={styles["head"]}>
          <tr>
            <th scope="col">Name</th>
            <th scope="col">Email</th>
            <th scope="col">Tier</th>
            <th scope="col">Premium ends</th>
            <th scope="col">Consultancy Link</th>
            <th scope="col">Joined</th>
            <th scope="col">Account</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <Row key={row.id} row={row} />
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
