import { TriangleAlert } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { ModuleChip } from "@/components/brand/module-chip";
import type { BankRow } from "@/modules/question-bank";

import styles from "./bank.module.css";
import { RecordingPill } from "./recording-pill";
import { StatePill } from "./state-pill";
import { actionTest } from "./action-test";
import { TestActions } from "./test-actions";
import { KIND_WORDS, MODULE_WORDS, takenWords, whyHead, whyLine } from "./words";

function Row({ row }: Readonly<{ row: BankRow }>): ReactNode {
  return (
    <li className={styles["row"]}>
      <Link href={`/admin/tests/${row.id}`} className={styles["name"]}>
        {row.title}
      </Link>
      <span className={styles["facts"]}>
        <span className={styles["fact"]}>
          <ModuleChip module={row.module} />
          {MODULE_WORDS[row.module]}
        </span>
        <span className={styles["fact"]}>{KIND_WORDS[row.kind]}</span>
        <span className={styles["fact"]}>
          <StatePill state={row.state} />
        </span>
        <span className={`${styles["fact"] ?? ""} ${styles["number"] ?? ""}`}>{row.size}</span>
        <span className={`${styles["fact"] ?? ""} ${styles["number"] ?? ""}`}>
          {takenWords(row.timesTaken)}
        </span>
        <span className={styles["fact"]}>
          <RecordingPill state={row.recording} />
        </span>
        <span className={styles["fact"]}>
          <TestActions test={actionTest(row)} where="row" />
        </span>
      </span>
      {row.problems.length === 0 || row.state === "published" ? null : (
        <p className={styles["why"]}>
          <TriangleAlert aria-hidden="true" strokeWidth={2.2} />
          <span>
            <b>{whyHead(row.state)}</b> {whyLine(row.problems)}
          </span>
        </p>
      )}
    </li>
  );
}

/**
 * The Question Bank's Tests (story 209; prototype: Admin, Question Bank): each with its title as
 * a link to its page, its Module, Test Kind, state as a word and a shape, its size, how many
 * times it was taken, whether a Listening Test's recordings play (ticket 26) and its More menu
 * (ticket 18); under a Test that cannot be published, why.
 * Titles are shown exactly as typed.
 */
export function BankList({ rows }: Readonly<{ rows: readonly BankRow[] }>): ReactNode {
  if (rows.length === 0) return <p className={styles["empty"]}>No Tests match these filters.</p>;
  return (
    <ul className={styles["list"]} aria-label="Tests in the Question Bank">
      {rows.map((row) => (
        <Row key={row.id} row={row} />
      ))}
    </ul>
  );
}
