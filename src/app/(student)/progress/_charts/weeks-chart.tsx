"use client";

import type { ReactNode } from "react";

import type { ProgressKind } from "@/lib/forms/progress";
import { staggerStyle } from "@/lib/motion";
import type { WeekCount } from "@/modules/progress";

import { weeksSummary, weekTip, weekTotal } from "../_parts/summaries";
import { weekDay } from "../_parts/words";
import { ChartCard, type PointProps } from "./chart-card";
import styles from "./charts.module.css";
import { DataTable } from "./data-table";
import { SwatchKey } from "./marks";
import { countSteps, linear, px } from "./scale";
import { ChartSvg, CountGrid, Label } from "./svg-parts";

/** Tests each week (story 144): stacked bars of Module Mocks and, above them, Express Mocks. */

const H = 230;
const PAD = { left: 34, right: 12, top: 18, bottom: 44 } as const;
const SLOT_MIN = 40;
const BAR_MAX = 40;
const LEAST_TOP = 4;

type Frame = {
  readonly slot: number;
  readonly bar: number;
  readonly y: (count: number) => number;
  readonly steps: readonly number[];
};

function frameOf(width: number, weeks: readonly WeekCount[], kind: ProgressKind | null): Frame {
  const top = Math.max(0, ...weeks.map((week) => weekTotal(week, kind)));
  const steps = countSteps(top, LEAST_TOP);
  const slot = (width - PAD.left - PAD.right) / Math.max(1, weeks.length);
  return {
    ...{ slot, steps },
    bar: Math.min(BAR_MAX, slot * 0.62),
    y: linear([0, steps.length - 1], [H - PAD.bottom, PAD.top]),
  };
}

type Block = { readonly from: number; readonly to: number; readonly look: string };

/** A bar's blocks: Module Mocks at the bottom, Express Mocks above them. */
function blocksOf(week: WeekCount, kind: ProgressKind | null): readonly Block[] {
  const modules = kind === "express" ? 0 : week.module;
  const express = kind === "module" ? 0 : week.express;
  return [
    { from: 0, to: modules, look: styles["moduleBar"] ?? "" },
    { from: modules, to: modules + express, look: styles["expressBar"] ?? "" },
  ].filter((block) => block.to > block.from);
}

type BarInput = {
  readonly frame: Frame;
  readonly week: WeekCount;
  readonly index: number;
  readonly kind: ProgressKind | null;
  readonly pointProps: (text: string) => PointProps;
};

function Bar({ frame, week, index, kind, pointProps }: Readonly<BarInput>): ReactNode {
  const x = PAD.left + frame.slot * index + (frame.slot - frame.bar) / 2;
  const { y } = frame;
  return (
    <g
      className={`${styles["point"] ?? ""} ${styles["bar"] ?? ""}`}
      {...pointProps(weekTip(week, kind))}
    >
      {blocksOf(week, kind).map((block) => (
        <rect
          key={block.look}
          className={`grow-up ${block.look}`}
          style={staggerStyle(index)}
          x={px(x)}
          y={px(y(block.to))}
          width={px(frame.bar)}
          height={px(y(block.from) - y(block.to))}
          rx={4}
        />
      ))}
      <Label x={x + frame.bar / 2} y={y(weekTotal(week, kind)) - 6} strong>
        {weekTotal(week, kind)}
      </Label>
      <Label x={x + frame.bar / 2} y={H - PAD.bottom + 17}>
        {weekDay(week.start)}
      </Label>
    </g>
  );
}

function Hatch(): ReactNode {
  return (
    <defs>
      <pattern
        id="express-hatch"
        width={6}
        height={6}
        patternUnits="userSpaceOnUse"
        patternTransform="rotate(45)"
      >
        <rect className={styles["hatchGround"]} width={6} height={6} />
        <rect className={styles["hatchLine"]} width={2.4} height={6} />
      </pattern>
    </defs>
  );
}

type SvgInput = {
  readonly width: number;
  readonly weeks: readonly WeekCount[];
  readonly kind: ProgressKind | null;
  readonly pointProps: (text: string) => PointProps;
};

function WeeksSvg({ width, weeks, kind, pointProps }: Readonly<SvgInput>): ReactNode {
  const frame = frameOf(width, weeks, kind);
  return (
    <ChartSvg width={width} height={H} label="Stacked bar chart of tests done each week">
      <Hatch />
      <CountGrid steps={frame.steps} y={frame.y} width={width} pad={PAD} />
      {weeks.map((week, index) => (
        <Bar key={week.start} {...{ frame, week, index, kind, pointProps }} />
      ))}
      <Label x={PAD.left + (width - PAD.left - PAD.right) / 2} y={H - 6}>
        Week starting
      </Label>
    </ChartSvg>
  );
}

function weeksTable(weeks: readonly WeekCount[]): ReactNode {
  return (
    <DataTable
      caption="Tests done each week"
      head={["Week starting", "Express Mocks", "Module Mocks", "Total"]}
      rows={weeks.map((week) => [
        weekDay(week.start),
        String(week.express),
        String(week.module),
        String(week.express + week.module),
      ])}
    />
  );
}

export function WeeksChart({
  weeks,
  kind,
}: Readonly<{ weeks: readonly WeekCount[]; kind: ProgressKind | null }>): ReactNode {
  return (
    <ChartCard
      id="weeks"
      title="Tests done each week"
      legend={
        <>
          {kind === "express" ? null : <SwatchKey look="module" label="Module Mock" />}
          {kind === "module" ? null : <SwatchKey look="express" label="Express Mock" />}
        </>
      }
      summary={weeksSummary(weeks, kind)}
      minWidth={Math.max(300, PAD.left + PAD.right + weeks.length * SLOT_MIN)}
      table={weeksTable(weeks)}
      draw={(width, pointProps) => (
        <WeeksSvg width={width} weeks={weeks} kind={kind} pointProps={pointProps} />
      )}
    />
  );
}
