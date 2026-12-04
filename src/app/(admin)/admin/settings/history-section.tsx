"use client";

import type { ReactNode } from "react";

import type { SettingHistoryLine } from "@/modules/settings";

import styles from "./settings.module.css";

const WHEN = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

/**
 * Settings › History (story 241): who changed what, when, from and to, newest first. A table on
 * a wide screen; each change a plain block of label and value lines on a phone (13.2).
 */
export function HistorySection({
  history,
}: Readonly<{ history: readonly SettingHistoryLine[] }>): ReactNode {
  if (history.length === 0)
    return <p className={styles["muted"]}>No Setting has been changed yet.</p>;
  return (
    <>
      <div className={styles["tableBox"]}>
        <table className={styles["table"]}>
          <caption className={styles["hidden"]}>History of changes to Settings</caption>
          <thead>
            <tr>
              <th scope="col">Changed</th>
              <th scope="col">When</th>
              <th scope="col">Who</th>
              <th scope="col">From</th>
              <th scope="col">To</th>
            </tr>
          </thead>
          <tbody>
            {history.map((line, at) => (
              <tr key={`${String(at)}-${line.at.toISOString()}`}>
                <th scope="row">{line.what}</th>
                <td data-label="When">
                  <time dateTime={line.at.toISOString()} suppressHydrationWarning>
                    {WHEN.format(line.at)}
                  </time>
                </td>
                <td data-label="Who">{line.who}</td>
                <td data-label="From">{line.from}</td>
                <td data-label="To">{line.to}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className={styles["muted"]}>The API key&apos;s value is never recorded.</p>
    </>
  );
}
