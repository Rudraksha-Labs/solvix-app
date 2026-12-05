import type { ReactNode } from "react";

import styles from "./admin-page.module.css";

/**
 * The page head on the admin side (design system 13.2): the title, one line of explanation (left
 * out where the prototype has none, as on the Overview) and the main action at the top right.
 */
export function AdminPageHead({
  title,
  line,
  action,
}: Readonly<{ title: string; line?: string; action?: ReactNode }>): ReactNode {
  return (
    <div className={styles["head"]}>
      <div className={styles["words"]}>
        <h1>{title}</h1>
        {line === undefined ? null : <p>{line}</p>}
      </div>
      {action === undefined ? null : <div className={styles["action"]}>{action}</div>}
    </div>
  );
}
