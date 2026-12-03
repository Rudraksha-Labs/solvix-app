import type { ReactNode } from "react";

import { ModuleChip } from "@/components/brand/module-chip";
import { MODULES } from "@/components/brand/module-glyph";

import styles from "./missing-piece.module.css";

/**
 * The shape of "Not found" and "Something went wrong" (story 264; design system 10.17): the four
 * Module chips as on the sign-up page, a short heading, one kind line saying what to do next, and
 * the ways on. Never an error's details.
 */
export function MissingPiece({
  title,
  line,
  children,
}: Readonly<{ title: string; line: string; children: ReactNode }>): ReactNode {
  return (
    <div className={styles["missing"]}>
      <div className={styles["board"]} aria-hidden="true">
        {MODULES.map((module) => (
          <ModuleChip key={module} module={module} drop />
        ))}
      </div>
      <h1>{title}</h1>
      <p className={styles["line"]}>{line}</p>
      <div className={styles["ways"]}>{children}</div>
    </div>
  );
}
