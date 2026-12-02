import type { ReactNode } from "react";

import styles from "./loading.module.css";

/** A loading shape the size of the form, never a blank screen (DS-20). */
export default function AuthLoading(): ReactNode {
  return (
    <div className={styles["shape"]} aria-busy="true" aria-label="Loading">
      <span className={styles["title"]} />
      <span className={styles["field"]} />
      <span className={styles["field"]} />
      <span className={styles["field"]} />
      <span className={styles["button"]} />
    </div>
  );
}
