import { Hammer } from "lucide-react";
import type { ReactNode } from "react";

import styles from "./admin-page.module.css";

/**
 * The page head on the admin side (design system 13.2): the title, one line of explanation and
 * the main action at the top right.
 */
export function AdminPageHead({
  title,
  line,
  action,
}: Readonly<{ title: string; line: string; action?: ReactNode }>): ReactNode {
  return (
    <div className={styles["head"]}>
      <div className={styles["words"]}>
        <h1>{title}</h1>
        <p>{line}</p>
      </div>
      {action === undefined ? null : <div className={styles["action"]}>{action}</div>}
    </div>
  );
}

/** An admin page that a later ticket fills: its head and a plain empty state saying so. */
export function LaterPage({ title, line }: Readonly<{ title: string; line: string }>): ReactNode {
  return (
    <>
      <AdminPageHead title={title} line={line} />
      <div className={styles["empty"]}>
        <Hammer aria-hidden="true" strokeWidth={2.2} />
        <p>
          <b>Being built.</b> This page comes in a later update of Solvix.
        </p>
      </div>
    </>
  );
}
