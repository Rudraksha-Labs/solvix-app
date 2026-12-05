"use client";

import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";

import { firstExamDate, GOAL_BANDS } from "@/lib/forms/student-settings";

import { saveMyGoal } from "../../settings/actions";
import { GoalForm } from "../../settings/_components/forms";
import styles from "./progress.module.css";
import { PROGRESS } from "./words";

/**
 * Change the Goal here (story 142): the same Goal as Settings, saved by the same action, which
 * checks it on the server. Once kept, the page is drawn again from the server with it.
 */
export function GoalChange({
  goal,
  open,
}: Readonly<{
  goal: { readonly targetBand: string; readonly examDate: string };
  open: boolean;
}>): ReactNode {
  const router = useRouter();
  const [saved, setSaved] = useState(false);
  return (
    <details className={styles["goalForm"]} open={open}>
      <summary className={styles["goalSummary"]}>
        {open ? PROGRESS.setGoal : PROGRESS.changeGoal}
      </summary>
      <div className={styles["goalFormIn"]}>
        <GoalForm
          goal={goal}
          bands={GOAL_BANDS}
          firstDay={firstExamDate()}
          save={async (values) => {
            const answer = await saveMyGoal(values);
            const kept = answer.ok && answer.data.ok;
            setSaved(kept);
            if (kept) router.refresh();
            return answer;
          }}
        />
        <p className={styles["saved"]} role="status">
          {saved ? "Your goal is saved." : ""}
        </p>
      </div>
    </details>
  );
}
