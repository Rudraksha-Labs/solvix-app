"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";

import {
  STATUS_WORDS,
  SUBJECT_WORDS,
  SUPPORT_SUBJECTS,
  supportHref,
  TICKET_STATUSES,
  type SupportQuery,
} from "@/lib/forms/support";

import bank from "../../tests/_parts/bank.module.css";
import styles from "./support.module.css";

/**
 * The Support page's filter bar (10.20; story 253; prototype: Admin, Support): the status as tabs
 * at the left, what a ticket is about as a select at the right. Every choice is part of the
 * address, so the server reads it and a filtered list can be shared.
 */

const SUBJECT_ALL = "all";

function subjectOf(value: string): SupportQuery["subject"] {
  return SUPPORT_SUBJECTS.find((subject) => subject === value);
}

export function SupportFilters({ query }: Readonly<{ query: SupportQuery }>): ReactNode {
  const router = useRouter();
  const filters = { status: query.status, subject: query.subject };
  return (
    <div className={`${bank["bar"] ?? ""} ${styles["filters"] ?? ""}`}>
      <nav className={bank["seg"]} aria-label="Status">
        {([undefined, ...TICKET_STATUSES] as const).map((status) => (
          <Link
            key={status ?? "all"}
            href={supportHref({ ...filters, status })}
            aria-current={query.status === status ? "true" : undefined}
          >
            {status === undefined ? "All" : STATUS_WORDS[status]}
          </Link>
        ))}
      </nav>
      <div className={bank["selects"]}>
        <label className={bank["hidden"]} htmlFor="sp-subject">
          What it is about
        </label>
        <select
          id="sp-subject"
          className={bank["inp"]}
          value={query.subject ?? SUBJECT_ALL}
          onChange={(event) => {
            router.push(supportHref({ ...filters, subject: subjectOf(event.currentTarget.value) }));
          }}
        >
          <option value={SUBJECT_ALL}>Every subject</option>
          {SUPPORT_SUBJECTS.map((subject) => (
            <option key={subject} value={subject}>
              {SUBJECT_WORDS[subject]}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
