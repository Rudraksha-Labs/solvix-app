import type { ReactNode } from "react";

import { PageLoading } from "@/components/brand/page-loading";

import styles from "./loading.module.css";

/**
 * An admin page that is coming (DS-20): a loading shape the size of the page head and a list,
 * inside the admin frame, then the loader after a second (owner, 7 December 2026), never a blank
 * screen. The frame's guard has already run.
 */
export default function AdminLoading(): ReactNode {
  return (
    <PageLoading>
      <div className={styles["shape"]} aria-busy="true" aria-label="Loading">
        <span className={styles["title"]} />
        <span className={styles["line"]} />
        <span className={styles["row"]} />
        <span className={styles["row"]} />
        <span className={styles["row"]} />
      </div>
    </PageLoading>
  );
}
