import { CircleCheck, Clock } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { dateWords } from "@/lib/time";

import styles from "./consultancies.module.css";
import { DownloadCsv } from "./download-csv";
import { linkStateWords, type StudentRow } from "./words";

/**
 * A Consultancy's Students (story 197; prototype: one Consultancy, "Its Students"): who joined
 * with its code, waiting for approval or linked, oldest first, downloadable as CSV.
 */
export function StudentsCard({
  consultancyId,
  rows,
}: Readonly<{ consultancyId: string; rows: readonly StudentRow[] }>): ReactNode {
  return (
    <section className={styles["card"]} aria-labelledby="cd-students">
      <div className={styles["cardHead"]}>
        <h2 id="cd-students">Its Students</h2>
        {rows.length === 0 ? null : <DownloadCsv consultancyId={consultancyId} />}
      </div>
      {rows.length === 0 ? (
        <p className={styles["hint"]}>No Students have joined with this code yet.</p>
      ) : (
        <StudentsTable rows={rows} />
      )}
    </section>
  );
}

function StudentsTable({ rows }: Readonly<{ rows: readonly StudentRow[] }>): ReactNode {
  return (
    <div className={styles["box"]}>
      <table className={styles["table"]}>
        <caption className={styles["hidden"]}>Students who joined with the code</caption>
        <thead>
          <tr>
            <th scope="col">Name</th>
            <th scope="col">Email</th>
            <th scope="col">Consultancy Link</th>
            <th scope="col">Code entered</th>
            <th scope="col">Joined Solvix</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={`${row.email}-${row.askedAt.toISOString()}`}>
              <th scope="row">
                <Link href={`/admin/students/${row.id}`} className={styles["name"]}>
                  {row.name}
                </Link>
              </th>
              <td data-label="Email" className={styles["wrap"]}>
                {row.email}
              </td>
              <td data-label="Consultancy Link">
                <LinkState state={row.state} />
              </td>
              <td data-label="Code entered">{dateWords(row.askedAt)}</td>
              <td data-label="Joined Solvix">{dateWords(row.joinedAt)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** A link's state as the admin status pill: a word and an icon (DS-4). */
function LinkState({ state }: Readonly<{ state: StudentRow["state"] }>): ReactNode {
  const { text, kind } = linkStateWords(state);
  const Icon = kind === "ok" ? CircleCheck : Clock;
  return (
    <span className={styles["state"]} data-kind={kind}>
      <Icon aria-hidden="true" strokeWidth={2.4} />
      {text}
    </span>
  );
}
