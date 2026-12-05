import type { ReactNode } from "react";

import type { StandingModule } from "@/modules/progress";

import { moduleName } from "../_parts/words";
import { px } from "./scale";
import styles from "./charts.module.css";

/**
 * Each Module's marker on a chart (design system 10.21): Reading a circle, Listening a square,
 * Writing a triangle, so a series is never told apart by colour alone; and the legend's swatches.
 */

export function Marker({
  module,
  x,
  y,
  r = 6,
}: Readonly<{ module: StandingModule; x: number; y: number; r?: number }>): ReactNode {
  if (module === "listening")
    return (
      <rect x={px(x - r + 0.5)} y={px(y - r + 0.5)} width={2 * r - 1} height={2 * r - 1} rx={2} />
    );
  if (module === "writing")
    return (
      <path
        d={`M${px(x)} ${px(y - r - 1)} ${px(x + r + 1)} ${px(y + r - 1)} ${px(x - r - 1)} ${px(y + r - 1)}z`}
      />
    );
  return <circle cx={px(x)} cy={px(y)} r={r} />;
}

/** A legend entry: the Module's marker in its colour, and its name. */
export function ModuleKey({ module }: Readonly<{ module: StandingModule }>): ReactNode {
  return (
    <span>
      <svg className={styles["key"]} data-c={module} viewBox="0 0 16 16" aria-hidden="true">
        <Marker module={module} x={8} y={8} r={5} />
      </svg>
      {moduleName(module)}
    </span>
  );
}

/** The target's legend entry: a short dashed line. */
export function TargetKey({ label }: Readonly<{ label: string }>): ReactNode {
  return (
    <span>
      <svg className={styles["keyWide"]} viewBox="0 0 22 16" aria-hidden="true">
        <line className={styles["target"]} x1={1} x2={21} y1={8} y2={8} />
      </svg>
      {label}
    </span>
  );
}

/** A swatch for a kind of mock or a state. */
export function SwatchKey({ look, label }: Readonly<{ look: string; label: string }>): ReactNode {
  return (
    <span>
      <i className={styles["swatch"]} data-look={look} aria-hidden="true" />
      {label}
    </span>
  );
}
