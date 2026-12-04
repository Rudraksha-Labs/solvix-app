"use client";

import { CircleCheck } from "lucide-react";
import type { ReactNode } from "react";

import { Button } from "@/components/form/button";

import { useAdminAction } from "../../consultancies/_parts/use-admin-action";
import { runAgainAction } from "../actions";
import styles from "./marking.module.css";
import type { FailedShown } from "./shown";
import { AI_MARKING, failedLine, markingTitle, ranAgainSaid, refusalWords } from "./words";

/**
 * The Markings that failed after every try (story 249; prototype: Admin, AI Marking, Failed
 * Markings), oldest first, each with "Run again". The Student sees "being prepared" meanwhile.
 */
export function FailedList({
  failed,
  now,
}: Readonly<{ failed: readonly FailedShown[]; now: Date }>): ReactNode {
  if (failed.length === 0)
    return (
      <p className={styles["empty"]}>
        <CircleCheck aria-hidden="true" strokeWidth={2.4} />
        {AI_MARKING.noneFailed}
      </p>
    );
  return (
    <>
      <ul className={styles["list"]} aria-label={AI_MARKING.failed}>
        {failed.map((row) => (
          <FailedRow key={row.markingId} row={row} now={now} />
        ))}
      </ul>
      <p className={styles["note"]}>{AI_MARKING.meanwhile}</p>
    </>
  );
}

type Answer =
  | { readonly ok: true }
  | { readonly ok: false; readonly reason: string }
  | { readonly problem: "not-found" };

function FailedRow({ row, now }: Readonly<{ row: FailedShown; now: Date }>): ReactNode {
  const action = useAdminAction(runAgainAction, (answer: Answer) => {
    if ("problem" in answer) return refusalWords("not-found");
    return answer.ok ? ranAgainSaid(row.student) : refusalWords(answer.reason);
  });
  return (
    <li>
      <div className={styles["grow"]}>
        <b>
          {row.student}, {markingTitle(row)}
        </b>
        <span>{failedLine(row, now)}</span>
      </div>
      <Button
        variant="ghost"
        small
        disabled={action.pending}
        aria-label={`${AI_MARKING.runAgain}: ${row.student}, ${markingTitle(row)}`}
        onClick={() => {
          const data = new FormData();
          data.set("markingId", row.markingId);
          action.send(data);
        }}
      >
        {action.pending ? "Running again…" : AI_MARKING.runAgain}
      </Button>
    </li>
  );
}
