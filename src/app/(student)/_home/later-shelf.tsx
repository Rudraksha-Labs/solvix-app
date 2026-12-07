import type { ReactNode } from "react";

import { ComingSoon } from "@/components/ui/coming-soon";

import styles from "./home.module.css";
import { HOME } from "./words";

/**
 * Where missions, the streak and badges will live (story 41; decision 130, changed by the owner
 * on 6 December 2026): a dashed shelf marked "Coming soon" with the shared label and one plain
 * line. No preview with made-up figures, which could pass for the Student's own (Release 5).
 */
export function LaterShelf(): ReactNode {
  return (
    <section className={styles["shelf"]} aria-labelledby="h-later">
      <div className={styles["shelfhead"]}>
        <h2 id="h-later">{HOME.shelf}</h2>
        <ComingSoon />
      </div>
      <p>{HOME.shelfLine}</p>
    </section>
  );
}
