import type { ReactNode } from "react";

import styles from "./module-chip.module.css";
import { ModuleGlyph, type Module } from "./module-glyph";

/**
 * A Module's chip (design system 9): its glyph on its colour, with the shape of the Solvix mark,
 * a rounded square for Reading and Speaking and a circle for Listening and Writing (decision 119).
 */
export function ModuleChip({
  module,
  drop = false,
}: Readonly<{ module: Module; drop?: boolean }>): ReactNode {
  return (
    <span
      className={drop ? `${styles["chip"] ?? ""} drop-in` : styles["chip"]}
      data-m={module}
      data-module={module}
    >
      <ModuleGlyph module={module} />
    </span>
  );
}
