import type { ReactNode } from "react";

import styles from "./loading-shape.module.css";

/**
 * A page that is coming (story 265; design system 10.17, DS-20): shapes the size of a page head
 * and its cards, shimmering (still with less motion), never a blank screen or a lone spinner.
 */
export function LoadingShape({ cards = 3 }: Readonly<{ cards?: number }>): ReactNode {
  return (
    <div className={styles["shape"]} aria-busy="true" aria-label="Loading" role="status">
      <span className={`${styles["title"] ?? ""} shimmer`} />
      <span className={`${styles["line"] ?? ""} shimmer`} />
      <div className={styles["cards"]}>
        {Array.from({ length: cards }, (_, index) => (
          <span key={index} className={`${styles["card"] ?? ""} shimmer`} />
        ))}
      </div>
    </div>
  );
}
