import type { ReactNode } from "react";

import styles from "./charts.module.css";
import { px } from "./scale";

/** The parts every Progress chart shares (design system 10.21): its SVG, axes and labels. */

export type Pad = {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
};

export function ChartSvg({
  width,
  height,
  label,
  children,
}: Readonly<{ width: number; height: number; label: string; children: ReactNode }>): ReactNode {
  return (
    <svg
      className={styles["svg"]}
      width={width}
      height={height}
      viewBox={`0 0 ${String(width)} ${String(height)}`}
      role="group"
      aria-label={label}
    >
      {children}
    </svg>
  );
}

/** The left and bottom axes. */
export function Axes({
  width,
  height,
  pad,
}: Readonly<{ width: number; height: number; pad: Pad }>): ReactNode {
  const base = height - pad.bottom;
  return (
    <g className={styles["axis"]}>
      <line x1={pad.left} x2={pad.left} y1={pad.top} y2={base} />
      <line x1={pad.left} x2={width - pad.right} y1={base} y2={base} />
    </g>
  );
}

/** A small label: centred under the chart, or wherever it is put. */
export function Label({
  x,
  y,
  strong = false,
  anchor = "middle",
  children,
}: Readonly<{
  x: number;
  y: number;
  strong?: boolean;
  anchor?: "start" | "middle" | "end";
  children: ReactNode;
}>): ReactNode {
  return (
    <text className={strong ? styles["t1"] : styles["t2"]} x={px(x)} y={px(y)} textAnchor={anchor}>
      {children}
    </text>
  );
}

/** Whole-number gridlines up the side, the bottom one an axis. */
export function CountGrid({
  steps,
  y,
  width,
  pad,
}: Readonly<{
  steps: readonly number[];
  y: (value: number) => number;
  width: number;
  pad: Pad;
}>): ReactNode {
  return steps.map((step) => (
    <g key={step}>
      <line
        className={step === 0 ? styles["axis"] : styles["grid2"]}
        x1={pad.left}
        x2={width - pad.right}
        y1={px(y(step))}
        y2={px(y(step))}
      />
      <Label x={pad.left - 7} y={y(step) + 4} anchor="end">
        {step}
      </Label>
    </g>
  ));
}
