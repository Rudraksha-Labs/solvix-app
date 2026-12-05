import type { ReactNode } from "react";

import type { Module } from "./module-glyph";
import styles from "./stamp.module.css";

type Look = "small" | "hero" | "wrapped";

/** The classes of each look: a small stamp and a Result's hero stamp land (11.1, Reveal). */
function classesOf(look: Look | undefined): string {
  const stamp = styles["stamp"] ?? "";
  if (look === "small" || look === "hero") return `${stamp} stamp-in`;
  return stamp;
}

/**
 * The stamp (design system 10.11): a number with its label, on a Module's colour, tilted. A Band
 * Score on a stamp always carries "estimate", "est. band" or "Estimated Band Score" as its label
 * (DS-7). The hero stamp is a Result's (`--fs-result`); a wrapped stamp is locked (10.13).
 */
export function Stamp({
  value,
  label,
  module,
  small = false,
  look,
}: Readonly<{
  value: ReactNode;
  label: string;
  /** A Module's colours, or the brand's for a figure of no one Module (the overall estimate). */
  module: Module | "brand";
  small?: boolean;
  look?: Look;
}>): ReactNode {
  const shown = look ?? (small ? "small" : undefined);
  return (
    <span className={classesOf(shown)} data-m={module} data-size={shown}>
      <b>{value}</b>
      <small>{label}</small>
    </span>
  );
}
