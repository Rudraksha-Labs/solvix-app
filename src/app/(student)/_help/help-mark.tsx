import type { ReactNode } from "react";

import styles from "./help.module.css";

/** The Help button's drawing (10.19): a speech bubble with a question mark. */
export function HelpMark(): ReactNode {
  return (
    <svg className={styles["mark"]} viewBox="0 0 32 32" aria-hidden="true">
      <path
        d="M6 6.5h20a3 3 0 0 1 3 3v11a3 3 0 0 1-3 3H15l-6.5 5v-5H6a3 3 0 0 1-3-3v-11a3 3 0 0 1 3-3z"
        fill="currentColor"
      />
      <path
        d="M12.6 12.2a3.4 3.4 0 1 1 4.6 3.2c-.8.3-1.2.9-1.2 1.7v.4"
        fill="none"
        className={styles["q"]}
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      <circle cx="16" cy="20.6" r="1.6" className={styles["qdot"]} />
    </svg>
  );
}
