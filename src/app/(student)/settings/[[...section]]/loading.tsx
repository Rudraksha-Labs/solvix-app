import type { ReactNode } from "react";

import { PageLoading } from "@/components/brand/page-loading";

import styles from "../_components/settings.module.css";

/**
 * A section that is coming: a card-shaped loading shape, then the loader after a second (owner, 7
 * December 2026), never a blank (DS-20).
 */
export default function SettingsSectionLoading(): ReactNode {
  return (
    <PageLoading>
      <div className={styles["card"]} aria-busy="true" aria-label="Loading" role="status">
        <span className={`${styles["shapeTitle"] ?? ""} shimmer`} />
        <span className={`${styles["shapeLine"] ?? ""} shimmer`} />
        <span className={`${styles["shapeField"] ?? ""} shimmer`} />
      </div>
    </PageLoading>
  );
}
