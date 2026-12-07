"use client";

import { Check, TriangleAlert, X } from "lucide-react";
import { useState, type ReactNode } from "react";

import { Button } from "@/components/form/button";
import { dateWords } from "@/lib/time";

import table from "../../consultancies/_parts/consultancies.module.css";
import { ApproveDialog, RejectDialog } from "./decide-dialogs";
import styles from "./links.module.css";
import type { WaitingRow } from "./words";

/**
 * The links waiting for approval (story 199; prototype: Admin, Consultancy links): oldest first,
 * the Student, their email, the Consultancy and the code they entered, when, and when they
 * joined, with "Approve" and "Reject" at the row's end. A table from 1100 px; below, each row is
 * a plain block (13.2).
 */

type Open = { readonly kind: "approve" | "reject"; readonly row: WaitingRow } | null;

export function WaitingList({
  rows,
  freeTier,
}: Readonly<{ rows: readonly WaitingRow[]; freeTier: string }>): ReactNode {
  const [open, setOpen] = useState<Open>(null);
  const close = (): void => {
    setOpen(null);
  };
  if (rows.length === 0)
    return (
      <p className={table["empty"]}>
        All done. A new link appears here when a Student enters a Partner Code.
      </p>
    );
  return (
    <>
      <div className={table["box"]}>
        <table className={table["table"]}>
          <caption className={table["hidden"]}>Consultancy links waiting for approval</caption>
          <Head />
          <tbody>
            {rows.map((row) => (
              <Row key={row.linkId} row={row} onOpen={setOpen} />
            ))}
          </tbody>
        </table>
      </div>
      {open?.kind === "approve" ? (
        <ApproveDialog row={open.row} freeTier={freeTier} onClose={close} />
      ) : null}
      {open?.kind === "reject" ? (
        <RejectDialog row={open.row} freeTier={freeTier} onClose={close} />
      ) : null}
    </>
  );
}

function Head(): ReactNode {
  return (
    <thead>
      <tr>
        <th scope="col">Student</th>
        <th scope="col">Email</th>
        <th scope="col">Consultancy</th>
        <th scope="col">Partner Code entered</th>
        <th scope="col">Sent</th>
        <th scope="col">Joined Solvix</th>
        <th scope="col">
          <span className={table["hidden"]}>Decision</span>
        </th>
      </tr>
    </thead>
  );
}

type RowProps = { readonly row: WaitingRow; readonly onOpen: (open: Open) => void };

function Row({ row, onOpen }: Readonly<RowProps>): ReactNode {
  return (
    <tr>
      <th scope="row" className={table["oneLine"]}>
        {row.name}
      </th>
      <td data-label="Email" className={`${table["email"] ?? ""} ${table["shrink"] ?? ""}`}>
        <span className={table["cut"]} title={row.email}>
          {row.email}
        </span>
      </td>
      <td data-label="Consultancy" className={table["shrink"]}>
        <ConsultancyCell row={row} />
      </td>
      <td data-label="Partner Code entered">
        <span className={table["code"]}>{row.partnerCode}</span>
      </td>
      <td data-label="Sent" className={table["oneLine"]}>
        {dateWords(row.askedAt)}
      </td>
      <td data-label="Joined Solvix" className={table["oneLine"]}>
        {row.joinedAt === null ? "" : dateWords(row.joinedAt)}
      </td>
      <td className={styles["acts"]}>
        <Decision row={row} onOpen={onOpen} />
      </td>
    </tr>
  );
}

/** The Consultancy, and a warning when its code was switched off after the Student asked. */
function ConsultancyCell({ row }: Readonly<{ row: WaitingRow }>): ReactNode {
  return (
    <>
      <span className={table["cut"]} title={row.consultancy}>
        {row.consultancy}
      </span>
      {row.codeActive ? null : (
        <span className={table["sub"]}>
          <span className={table["state"]} data-kind="wait">
            <TriangleAlert aria-hidden="true" strokeWidth={2.4} />
            Its code is switched off
          </span>
        </span>
      )}
    </>
  );
}

function Decision({ row, onOpen }: Readonly<RowProps>): ReactNode {
  return (
    <>
      <Button
        variant="ink"
        small
        aria-label={`Approve ${row.name}'s link`}
        onClick={() => {
          onOpen({ kind: "approve", row });
        }}
      >
        <Check aria-hidden="true" strokeWidth={2.4} />
        Approve
      </Button>
      <Button
        variant="danger"
        small
        aria-label={`Reject ${row.name}'s link`}
        onClick={() => {
          onOpen({ kind: "reject", row });
        }}
      >
        <X aria-hidden="true" strokeWidth={2.4} />
        Reject
      </Button>
    </>
  );
}
