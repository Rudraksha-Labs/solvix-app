import type { ReactNode } from "react";

import type { MarkingToRead } from "@/modules/marking";

import styles from "./marking.module.css";
import { AI_MARKING } from "./words";

/**
 * The task and the Student's answer under a Marking, folded away (story 250): an Admin reads them
 * to judge the band. Shown as plain text, never as markup. At the detailed depth, what the AI
 * Provider said went well and wrong, with quotes, as the Student's Result showed it.
 */
export function MarkingText({ marking }: Readonly<{ marking: MarkingToRead }>): ReactNode {
  return (
    <>
      <details className={styles["text"]}>
        <summary>{AI_MARKING.task}</summary>
        <p>{marking.taskText}</p>
      </details>
      <details className={styles["text"]}>
        <summary>{AI_MARKING.answer}</summary>
        <p>{marking.answer}</p>
      </details>
    </>
  );
}
