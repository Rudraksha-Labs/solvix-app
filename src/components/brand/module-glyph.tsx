import type { ReactNode } from "react";

import styles from "./module-glyph.module.css";

/** The four Modules, in the order of the Solvix mark. */
export const MODULES = ["reading", "listening", "writing", "speaking"] as const;
export type Module = (typeof MODULES)[number];

/** Each Module's drawn shape (design system 9), copied from the prototype's paths. */
function GlyphShape({ module }: Readonly<{ module: Module }>): ReactNode {
  switch (module) {
    case "reading":
      return (
        <>
          <path d="M22 12v27H7V26A14 14 0 0 1 21 12h1z" />
          <path d="M26 12v27h15V26a14 14 0 0 0-14-14h-1z" />
        </>
      );
    case "listening":
      return (
        <>
          <circle cx="11" cy="24" r="6.5" />
          <path
            d="M22 13.5a14.5 14.5 0 0 1 0 21M31 6.5a25 25 0 0 1 0 35"
            className={styles["stroke"]}
          />
        </>
      );
    case "writing":
      return (
        <>
          <path d="M13.5 28.5 31 11" className={styles["nib"]} />
          <path d="M8 41h32" className={styles["line"]} />
          <circle cx="37.5" cy="8.5" r="3.5" />
        </>
      );
    case "speaking":
      return (
        <>
          <circle cx="26" cy="21" r="15.5" />
          <path d="M8 43l5-17 13 9z" />
        </>
      );
  }
}

export function ModuleGlyph({ module }: Readonly<{ module: Module }>): ReactNode {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" className={styles["glyph"]}>
      <GlyphShape module={module} />
    </svg>
  );
}
