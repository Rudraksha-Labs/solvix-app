import Link from "next/link";
import type { ReactNode } from "react";

import styles from "./solvix-mark.module.css";

/**
 * The Solvix mark (design system 8; decisions 116 and 119): four shapes in the Module colours,
 * rounded squares for Reading (top left) and Speaking (bottom right), circles for Listening (top
 * right) and Writing (bottom left), beside the word Solvix. A link to Home.
 */
export function SolvixMark({ onDark = false }: Readonly<{ onDark?: boolean }>): ReactNode {
  return (
    <Link
      href="/"
      className={styles["mark"]}
      data-on-dark={onDark ? "true" : undefined}
      aria-label="Solvix home"
    >
      <MarkShapes />
      <span>Solvix</span>
    </Link>
  );
}

/**
 * The mark on the admin side (design system 8.3; story 45): the same mark and word, then the word
 * "Admin" in a small ink tag. A link to the admin Overview.
 */
export function SolvixAdminMark(): ReactNode {
  return (
    <Link
      href="/admin"
      className={styles["mark"]}
      data-admin="true"
      aria-label="Solvix Admin: Overview"
    >
      <MarkShapes />
      <span>Solvix</span>
      <b className={styles["admin"]}>Admin</b>
    </Link>
  );
}

/** The four shapes alone, drawn on a 32 by 32 box. Decoration: hidden from screen readers. */
export function MarkShapes(): ReactNode {
  return (
    <svg
      viewBox="0 0 32 32"
      aria-hidden="true"
      className={styles["shapes"]}
      data-testid="mark-shapes"
    >
      <rect x="1" y="1" width="14" height="14" rx="5" className={styles["reading"]} />
      <rect x="17" y="1" width="14" height="14" rx="7" className={styles["listening"]} />
      <rect x="1" y="17" width="14" height="14" rx="7" className={styles["writing"]} />
      <rect x="17" y="17" width="14" height="14" rx="5" className={styles["speaking"]} />
    </svg>
  );
}
