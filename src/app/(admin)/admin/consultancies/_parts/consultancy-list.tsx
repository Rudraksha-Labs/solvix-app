import Link from "next/link";
import type { ReactNode } from "react";

import type { ConsultancyListItem } from "@/modules/consultancies";

import { CodeSwitch } from "./code-switch";
import styles from "./consultancies.module.css";
import { CopyCode } from "./copy-code";

/** A Consultancy with its Students now (ticket 15): waiting for approval, on a Trial, paying. */
export type ConsultancyRow = ConsultancyListItem & {
  readonly waiting: number;
  readonly onTrial: number;
  readonly paying: number;
};

/**
 * Every Consultancy (stories 194 to 196; prototype: Admin, Consultancies): its contact, its
 * Partner Code with a copy button, how many Students joined with the code, how many of them are
 * waiting for approval, on a Trial and paying, and the code's switch with its state in words. A
 * table from 1100 px; below, each row is a plain block (13.2).
 */
export function ConsultancyList({
  items,
}: Readonly<{ items: readonly ConsultancyRow[] }>): ReactNode {
  if (items.length === 0)
    return (
      <p className={styles["empty"]}>
        No Consultancies yet. Add one, and its Partner Code is ready for its Students.
      </p>
    );
  return (
    <div className={styles["box"]}>
      <table className={styles["table"]}>
        <caption className={styles["hidden"]}>Consultancies and their Partner Codes</caption>
        <thead>
          <tr>
            <th scope="col">Consultancy</th>
            <th scope="col">Contact</th>
            <th scope="col">Partner Code</th>
            <th scope="col" className={styles["number"]}>
              Students joined
            </th>
            <th scope="col">Its Students now</th>
            <th scope="col">Code</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <Row key={item.id} item={item} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Row({ item }: Readonly<{ item: ConsultancyRow }>): ReactNode {
  return (
    <tr>
      <th scope="row">
        <Link href={`/admin/consultancies/${item.id}`} className={styles["name"]}>
          {item.name}
        </Link>
      </th>
      <td data-label="Contact">
        <span>{item.contactPerson}</span>
        {item.phone === "" ? null : <span className={styles["sub"]}>{item.phone}</span>}
      </td>
      <td data-label="Partner Code">
        <span className={styles["codeRow"]}>
          <span className={styles["code"]}>{item.partnerCode}</span>
          <CopyCode code={item.partnerCode} />
        </span>
      </td>
      <td data-label="Students joined" className={styles["number"]}>
        {item.studentsJoined}
      </td>
      <td data-label="Its Students now">
        <Figures item={item} />
      </td>
      <td data-label="Code">
        <CodeSwitch id={item.id} code={item.partnerCode} active={item.codeActive} />
      </td>
    </tr>
  );
}

/** How many of its Students are waiting, on a Trial and paying, each a figure and its words. */
function Figures({ item }: Readonly<{ item: ConsultancyRow }>): ReactNode {
  const figures = [
    [item.waiting, "waiting for approval"],
    [item.onTrial, "on a Trial"],
    [item.paying, "paying"],
  ] as const;
  return (
    <span className={styles["figures"]}>
      {figures.map(([count, words]) => (
        <span key={words}>
          <b className={styles["number"]}>{count}</b> <span>{words}</span>
        </span>
      ))}
    </span>
  );
}
