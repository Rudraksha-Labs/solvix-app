import type { ReactNode } from "react";

import styles from "./module-mark.module.css";
import { ModuleGlyph, type Module } from "./module-glyph";

/**
 * The small Module mark of the admin area (design system 13, the prototype's `.ax-mod`): the
 * Module's glyph on its colour in a 24 px square, beside the Module's name. Admin screens use it
 * instead of the sign-up board's large chip; the name next to it is what screen readers hear.
 * `large` is 44 px, beside a page's title or a choice of two lines.
 */
export function ModuleMark({
  module,
  size = "small",
}: Readonly<{ module: Module; size?: "small" | "large" }>): ReactNode {
  return (
    <span
      className={styles["mark"]}
      data-m={module}
      data-size={size === "large" ? "large" : undefined}
      aria-hidden="true"
    >
      <ModuleGlyph module={module} />
    </span>
  );
}
