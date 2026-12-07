import type { ReactNode } from "react";

import { PageLoading } from "@/components/brand/page-loading";

import styles from "./loading.module.css";

/**
 * A loading shape the size of the form, then the loader after a second (owner, 7 December 2026),
 * never a blank screen (DS-20).
 */
export default function AuthLoading(): ReactNode {
  return (
    <PageLoading>
      <div className={styles["shape"]} aria-busy="true" aria-label="Loading">
        <span className={styles["title"]} />
        <span className={styles["field"]} />
        <span className={styles["field"]} />
        <span className={styles["field"]} />
        <span className={styles["button"]} />
      </div>
    </PageLoading>
  );
}
