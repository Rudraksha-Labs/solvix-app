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

/**
 * The four shapes alone, drawn on a 32 by 32 box. Decoration: hidden from screen readers. Each
 * shape sits at its corner; moving, they follow each other round the corners, clockwise and
 * steady (the corner chase): while the pointer is on the logo ("hover", the default), or all
 * the time in the loader ("always"). Still for anyone who asks for less motion.
 */
export function MarkShapes({
  moving = "hover",
}: Readonly<{ moving?: "hover" | "always" }>): ReactNode {
  return (
    <svg
      viewBox="0 0 32 32"
      aria-hidden="true"
      className={styles["shapes"]}
      data-testid={moving === "hover" ? "mark-shapes" : undefined}
      data-moving={moving}
    >
      <rect x="1" y="1" width="14" height="14" rx="5" className={styles["reading"]} />
      <rect x="1" y="1" width="14" height="14" rx="7" className={styles["listening"]} />
      <rect x="1" y="1" width="14" height="14" rx="7" className={styles["writing"]} />
      <rect x="1" y="1" width="14" height="14" rx="5" className={styles["speaking"]} />
    </svg>
  );
}

/** The words under the reload splash (owner, 8 December 2026); screen readers hear "Loading". */
export const LOADER_WORDS = "Getting it ready…";

/**
 * A page that is coming (story 265; DS-20; owner, 7 December 2026): the mark's corner chase in
 * the middle of the space the page will take. Never a blank screen. It has no words (owner, 16
 * December 2026, decision 212): the words "Getting it ready…" belong to the reload splash only;
 * a page or tab switching shows the mark alone. Screen readers still hear "Loading".
 */
export function MarkLoader({ section = false }: Readonly<{ section?: boolean }>): ReactNode {
  return (
    <div
      className={styles["loader"]}
      role="status"
      aria-busy="true"
      aria-label="Loading"
      data-section={section ? "true" : undefined}
    >
      <MarkShapes moving="always" />
    </div>
  );
}
