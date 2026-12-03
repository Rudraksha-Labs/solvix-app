import type { ReactNode } from "react";

import styles from "../_components/settings.module.css";

/** A section that is coming: a card-shaped loading shape, never a blank (DS-20). */
export default function SettingsSectionLoading(): ReactNode {
  return (
    <div className={styles["card"]} aria-busy="true" aria-label="Loading" role="status">
      <span className={`${styles["shapeTitle"] ?? ""} shimmer`} />
      <span className={`${styles["shapeLine"] ?? ""} shimmer`} />
      <span className={`${styles["shapeField"] ?? ""} shimmer`} />
    </div>
  );
}
