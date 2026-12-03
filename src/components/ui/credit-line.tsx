import type { ReactNode } from "react";

import styles from "./credit-line.module.css";

/** Who makes Solvix (decisions 136 and 138). */
const STUDIO = "Rudraksha Labs";

/**
 * The credit line (story 275; design system 10.23 and 11.6): on Home and Settings only, always
 * the last thing on the page and at the bottom of the screen when the page is short. The name is
 * plain bold ink and still: no typing, no caret (decision 144).
 */
export function CreditLine({ year }: Readonly<{ year: number }>): ReactNode {
  return (
    <footer className={styles["credit"]}>
      <span>© {year} Solvix. All rights reserved.</span>
      <span>
        A product of <b className={styles["name"]}>{STUDIO}</b>
      </span>
    </footer>
  );
}
