import type { ReactNode } from "react";

import styles from "./coming-soon.module.css";

/**
 * The one label for a planned feature not built yet (story 267, decision 130; design system
 * 10.12 and DS-21): a dashed pill saying "Coming soon", the same everywhere.
 */
export function ComingSoon(): ReactNode {
  return (
    <span className={styles["later"]} data-tag="later">
      Coming soon
    </span>
  );
}
