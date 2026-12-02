import { CircleAlert, CircleCheck } from "lucide-react";
import type { ReactNode } from "react";

import styles from "./auth-form.module.css";

/** A message about the whole form: its words with a mark, never colour alone (DS-4). */
export function Notice({
  kind,
  children,
}: Readonly<{ kind: "bad" | "ok"; children: ReactNode }>): ReactNode {
  const Icon = kind === "bad" ? CircleAlert : CircleCheck;
  return (
    <p className={styles["notice"]} data-kind={kind} role={kind === "bad" ? "alert" : "status"}>
      <Icon aria-hidden="true" strokeWidth={2.4} />
      <span>{children}</span>
    </p>
  );
}
