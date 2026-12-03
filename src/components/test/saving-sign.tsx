import { Check, CloudOff, TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";

import styles from "./saving-sign.module.css";

/**
 * The saving sign (stories 74 and 75; design system 10.9): beside the test's title, a status the
 * screen reader hears. At first "Answers save as you go"; "Saved" with a tick after each save;
 * while offline, that the answers are kept on this device; after a failed save, that it will try
 * again. Never green or red in a running test (2.5).
 */

export type SaveStatus = "ready" | "saving" | "saved" | "offline" | "retrying";

export const SAVE_WORDS: Readonly<Record<SaveStatus, string>> = {
  ready: "Answers save as you go",
  saving: "Saving…",
  saved: "Saved",
  offline: "Offline: answers are kept on this device",
  retrying: "Not saved yet: trying again",
};

function Mark({ status }: Readonly<{ status: SaveStatus }>): ReactNode {
  if (status === "saved") return <Check aria-hidden="true" strokeWidth={3} />;
  if (status === "offline") return <CloudOff aria-hidden="true" strokeWidth={2.4} />;
  if (status === "retrying") return <TriangleAlert aria-hidden="true" strokeWidth={2.4} />;
  return null;
}

export function SavingSign({ status }: Readonly<{ status: SaveStatus }>): ReactNode {
  return (
    <span className={styles["saved"]} role="status" data-status={status}>
      <Mark status={status} />
      <span key={status} className={styles["words"]}>
        {SAVE_WORDS[status]}
      </span>
    </span>
  );
}
