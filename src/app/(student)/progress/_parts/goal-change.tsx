"use client";

import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";

import { firstExamDate, GOAL_BANDS } from "@/lib/forms/student-settings";

import { saveMyGoal } from "../../settings/actions";
import { GoalForm } from "../../settings/_components/forms";
import styles from "./progress.module.css";
import { PROGRESS } from "./words";

/** The Goal form and its saved line, saved by the same action as Settings. */
function GoalFormHere({
  goal,
}: Readonly<{ goal: { readonly targetBand: string; readonly examDate: string } }>): ReactNode {
  const router = useRouter();
  const [saved, setSaved] = useState(false);
  return (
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
  );
}

/**
 * Set or change the Goal here (story 142): the same Goal as Settings, checked on the server.
 * With no Goal yet the form is simply shown, as the card's heading already asks for it; with one,
 * "Change my goal" opens it. Once kept, the page is drawn again from the server with it.
 */
export function GoalChange({
  goal,
  open,
}: Readonly<{
  goal: { readonly targetBand: string; readonly examDate: string };
  open: boolean;
}>): ReactNode {
  if (open)
    return (
      <div className={styles["goalForm"]}>
        <GoalFormHere goal={goal} />
      </div>
    );
  return (
    <details className={styles["goalForm"]}>
      <summary className={styles["goalSummary"]}>{PROGRESS.changeGoal}</summary>
      <GoalFormHere goal={goal} />
    </details>
  );
}
