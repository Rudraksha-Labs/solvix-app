import Link from "next/link";
import type { ReactNode } from "react";

import { figureWords } from "@/app/(student)/results/_parts/words";
import { timeWords } from "@/app/(student)/results/[attemptId]/words";
import { KIND_NAMES, MODULE_NAMES } from "@/app/(student)/tests/_words/test-words";
import { ModuleMark } from "@/components/brand/module-mark";
import { bandText } from "@/lib/forms/band-tables";
import { priceWords } from "@/lib/forms/settings";
import { dateWords } from "@/lib/time";
import type { MonthlyAllowance } from "@/modules/entitlements";
import type { ResultRow, ResultsPage } from "@/modules/results";

import table from "../../consultancies/_parts/consultancies.module.css";
import type { SupportRowShown } from "../../support/_parts/load";
import support from "../../support/_parts/support.module.css";
import { TicketRow } from "../../support/_parts/ticket-list";
import type { HistoryLine, RequestRow } from "./student";
import { ExtraMocksButton } from "./account-buttons";
import { allowanceWords, historyWhat, requestKindWords, requestStateWords } from "./student-words";
import styles from "./student.module.css";

/**
 * The cards of one Student's page that only show (story 184; prototype: One Student): the
 * Monthly Allowance with "Give extra mocks", the Premium Requests, the Attempts with their
 * figures (each opening its Result as the Student sees it), the support tickets and the history
 * of actions.
 */

type Student = { readonly id: string; readonly name: string };

export function AllowanceCard({
  student,
  allowance,
}: Readonly<{ student: Student; allowance: MonthlyAllowance }>): ReactNode {
  return (
    <section className={styles["card"]} aria-labelledby="st-allowance">
      <div className={styles["cardHead"]}>
        <h2 id="st-allowance">Monthly Allowance</h2>
        <ExtraMocksButton student={student} />
      </div>
      <dl className={styles["dl"]}>
        {allowance.kinds.map((line) => {
          const words = allowanceWords(line);
          return (
            <div key={line.kind}>
              <dt>{words.label}</dt>
              <dd>
                <b className={table["number"]}>{words.text}</b>
                {words.sub === "" ? null : <span className={styles["sub"]}>{words.sub}</span>}
              </dd>
            </div>
          );
        })}
      </dl>
      <p className={styles["sub"]}>
        Left this month. Starts again on {dateWords(allowance.restartsAt)}.
      </p>
    </section>
  );
}

function RequestsTable({ requests }: Readonly<{ requests: readonly RequestRow[] }>): ReactNode {
  return (
    <div className={table["box"]}>
      <table className={table["table"]}>
        <caption className={table["hidden"]}>Premium Requests</caption>
        <thead>
          <tr>
            <th scope="col">Sent</th>
            <th scope="col">Kind</th>
            <th scope="col">Tier</th>
            <th scope="col">Amount</th>
            <th scope="col">State</th>
            <th scope="col">Reason</th>
          </tr>
        </thead>
        <tbody>
          {requests.map((request) => (
            <tr key={request.id}>
              <th scope="row">{dateWords(request.sentAt)}</th>
              <td data-label="Kind">{requestKindWords(request.kind)}</td>
              <td data-label="Tier">{request.tierName}</td>
              <td data-label="Amount">{priceWords(request.amount)}</td>
              <td data-label="State">{requestStateWords(request.state)}</td>
              <td data-label="Reason" className={table["wrap"]}>
                {request.reason ?? ""}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function RequestsCard({
  requests,
}: Readonly<{ requests: readonly RequestRow[] }>): ReactNode {
  return (
    <section className={styles["card"]} aria-labelledby="st-requests">
      <h2 id="st-requests">Premium Requests</h2>
      {requests.length === 0 ? (
        <p className={table["empty"]}>No Premium Requests yet.</p>
      ) : (
        <RequestsTable requests={requests} />
      )}
      <Link className={styles["more"]} href="/admin/requests">
        Open Premium Requests
      </Link>
    </section>
  );
}

/** The figure the Result shows; a Band Score always says it is an estimate (DS-7). */
function Figure({ row }: Readonly<{ row: ResultRow }>): ReactNode {
  if (row.figure.kind !== "band") return <span>{figureWords(row.figure)}</span>;
  return (
    <span>
      <b className={table["number"]}>{bandText(row.figure.band)}</b>{" "}
      <span className={styles["sub"]}>(an estimate)</span>
    </span>
  );
}

function AttemptRow({ studentId, row }: Readonly<{ studentId: string; row: ResultRow }>) {
  return (
    <tr>
      <th scope="row">{row.title}</th>
      <td data-label="Module">
        <span className={styles["module"]}>
          <ModuleMark module={row.module} />
          {MODULE_NAMES[row.module]}
        </span>
      </td>
      <td data-label="Test Kind">{KIND_NAMES[row.kind]}</td>
      <td data-label="Date">{dateWords(row.submittedAt)}</td>
      <td data-label="Time taken">{timeWords(row.secondsTaken)}</td>
      <td data-label="Score">
        <Figure row={row} />
      </td>
      <td data-label="Result">
        <Link
          className={styles["more"]}
          href={`/admin/students/${studentId}/results/${row.attemptId}`}
        >
          Open the Result
        </Link>
      </td>
    </tr>
  );
}

function AttemptsPager({ studentId, page }: Readonly<{ studentId: string; page: ResultsPage }>) {
  if (page.pages <= 1) return null;
  const href = (to: number) => `/admin/students/${studentId}?attempts=${String(to)}`;
  return (
    <nav className={styles["pager"]} aria-label="Pages of Attempts">
      <span className={styles["sub"]}>
        Page {page.page} of {page.pages}
      </span>
      {page.page > 1 ? (
        <Link className={styles["more"]} href={href(page.page - 1)}>
          Newer
        </Link>
      ) : null}
      {page.page < page.pages ? (
        <Link className={styles["more"]} href={href(page.page + 1)}>
          Older
        </Link>
      ) : null}
    </nav>
  );
}

export function AttemptsCard({
  studentId,
  attempts,
}: Readonly<{ studentId: string; attempts: ResultsPage }>): ReactNode {
  return (
    <section className={styles["card"]} aria-labelledby="st-attempts">
      <h2 id="st-attempts">Attempts</h2>
      {attempts.rows.length === 0 ? (
        <p className={table["empty"]}>No Attempts yet.</p>
      ) : (
        <div className={table["box"]}>
          <table className={table["table"]}>
            <caption className={table["hidden"]}>Attempts, newest first</caption>
            <thead>
              <tr>
                <th scope="col">Test</th>
                <th scope="col">Module</th>
                <th scope="col">Test Kind</th>
                <th scope="col">Date</th>
                <th scope="col">Time taken</th>
                <th scope="col">Score</th>
                <th scope="col">Result</th>
              </tr>
            </thead>
            <tbody>
              {attempts.rows.map((row) => (
                <AttemptRow key={row.attemptId} studentId={studentId} row={row} />
              ))}
            </tbody>
          </table>
        </div>
      )}
      <AttemptsPager studentId={studentId} page={attempts} />
    </section>
  );
}

/** The Student's support tickets with their status, each opening on the Support page (story 184). */
export function SupportCard({
  tickets,
}: Readonly<{ tickets: readonly SupportRowShown[] }>): ReactNode {
  return (
    <section className={styles["card"]} aria-labelledby="st-support">
      <h2 id="st-support">Support tickets</h2>
      {tickets.length === 0 ? (
        <p className={table["empty"]}>No support tickets from this Student.</p>
      ) : (
        <ul className={support["mini"]} aria-label="Their support tickets">
          {tickets.map((row) => (
            <li key={row.id}>
              <TicketRow row={row} current={false} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function HistoryCard({ history }: Readonly<{ history: readonly HistoryLine[] }>): ReactNode {
  return (
    <section className={styles["card"]} aria-labelledby="st-history">
      <h2 id="st-history">History of actions</h2>
      <ol className={styles["log"]}>
        {history.map((line) => (
          <li key={`${line.at.toISOString()}-${line.what}`}>
            <span className={styles["sub"]}>{dateWords(line.at)}</span>
            <div>
              <b>{line.who}</b> {historyWhat(line.what)}
              {line.reason === null ? null : (
                <span className={styles["reason"]}>Reason: {line.reason}</span>
              )}
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
