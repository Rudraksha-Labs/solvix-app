import { Layers, Zap } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import type { TestKind } from "@/lib/test-format";
import type { BankRow } from "@/modules/question-bank";

import styles from "./bank.module.css";
import { RecordingPill } from "./recording-pill";
import { StatePill } from "./state-pill";
import { actionTest } from "./action-test";
import { TestActions } from "./test-actions";
import { KIND_WORDS, takenWords } from "./words";

/** A row's Test Kind as a small mark (owner, 8 December 2026): a bolt for Express, layers for Module. */
function KindMark({ kind }: Readonly<{ kind: TestKind }>): ReactNode {
  const Mark = kind === "express" ? Zap : Layers;
  return (
    <span className={styles["kindMark"]} data-kind={kind} title={KIND_WORDS[kind]}>
      <Mark aria-hidden="true" strokeWidth={2.4} />
      <span className={styles["hidden"]}>{KIND_WORDS[kind]}</span>
    </span>
  );
}

function Row({ row }: Readonly<{ row: BankRow }>): ReactNode {
  return (
    <li className={styles["row"]}>
      <span className={styles["nameCell"]}>
        <KindMark kind={row.kind} />
        <Link href={`/admin/tests/${row.id}`} className={styles["name"]}>
          {row.title}
        </Link>
      </span>
      <span className={styles["facts"]}>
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
    </li>
  );
}

/**
 * The Question Bank's Tests for the chosen Module (story 209; prototype: Admin, Question Bank;
 * owner, 8 December 2026: the Module is its tab, so no heading repeats it). Each Test with its
 * Test Kind as a small mark, its title as a link to its page, its state as a word and a shape, its
 * size, how many times it was taken, whether a Listening Test's recordings play (ticket 26) and
 * its More menu (ticket 18). Titles are shown exactly as typed.
 */
export function BankList({ rows }: Readonly<{ rows: readonly BankRow[] }>): ReactNode {
  if (rows.length === 0) return <p className={styles["empty"]}>No Tests match these filters.</p>;
  return (
    <ul className={styles["list"]} aria-label="Tests">
      {rows.map((row) => (
        <Row key={row.id} row={row} />
      ))}
    </ul>
  );
}
