import type { ReactNode } from "react";

import type { Module } from "./module-glyph";
import styles from "./stamp.module.css";

/**
 * The stamp (design system 10.11): a number with its label, on a Module's colour, tilted. A Band
 * Score on a stamp always carries "estimate" or "est. band" as its label (DS-7).
 */
export function Stamp({
  value,
  label,
  module,
  small = false,
}: Readonly<{ value: string; label: string; module: Module; small?: boolean }>): ReactNode {
  return (
    <span
      className={small ? `${styles["stamp"] ?? ""} stamp-in` : styles["stamp"]}
      data-m={module}
      data-size={small ? "small" : undefined}
    >
      <b>{value}</b>
      <small>{label}</small>
    </span>
  );
}
