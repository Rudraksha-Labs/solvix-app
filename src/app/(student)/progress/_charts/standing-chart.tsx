"use client";

import type { ReactNode } from "react";

import { bandText } from "@/lib/forms/band-tables";
import type { StandingRow } from "@/modules/progress";

import { standingSummary, standingTip, stateWords } from "../_parts/summaries";
import { moduleName, PROGRESS } from "../_parts/words";
import { ChartCard, type PointProps } from "./chart-card";
import styles from "./charts.module.css";
import { DataTable } from "./data-table";
import { Marker, SwatchKey, TargetKey } from "./marks";
import { bandBottom, halfBands, linear, px } from "./scale";

/**
 * Where I stand (story 143): each Module's band now, where it started, the target and the
 * distance, in one chart that compares the Modules; Speaking "Coming soon".
 */

const ROW_H = 58;
const PAD = { left: 12, right: 14, top: 30, bottom: 34 } as const;

type Frame = {
  readonly width: number;
  readonly height: number;
  readonly x: (band: number) => number;
  readonly bottom: number;
};

function frameOf(width: number, rows: readonly StandingRow[], target: number | null): Frame {
  const bands = rows.flatMap((row) => [row.start, row.now]);
  const bottom = bandBottom(target === null ? bands : [...bands, target]);
  return {
    width,
    bottom,
    height: PAD.top + (rows.length + 1) * ROW_H + PAD.bottom,
    x: linear([bottom, 9], [PAD.left, width - PAD.right]),
  };
}

function Axis({ frame }: Readonly<{ frame: Frame }>): ReactNode {
  const base = frame.height - PAD.bottom;
  return (
    <g>
      {halfBands(frame.bottom).map((band) => (
        <g key={band}>
          <line
            className={band % 1 === 0 ? styles["grid"] : styles["grid2"]}
            x1={px(frame.x(band))}
            x2={px(frame.x(band))}
            y1={PAD.top}
            y2={base}
          />
          {band % 1 === 0 ? (
            <text className={styles["t2"]} x={px(frame.x(band))} y={base + 16} textAnchor="middle">
              {band}
            </text>
          ) : null}
        </g>
      ))}
      <text className={styles["t2"]} x={frame.width / 2} y={frame.height - 4} textAnchor="middle">
        Band Score
      </text>
    </g>
  );
}

function Target({ frame, target }: Readonly<{ frame: Frame; target: number }>): ReactNode {
  const x = frame.x(target);
  return (
    <g>
      <line
        className={styles["target"]}
        x1={px(x)}
        x2={px(x)}
        y1={PAD.top - 8}
        y2={frame.height - PAD.bottom}
      />
      <rect className={styles["targetBox"]} x={px(x - 38)} y={2} width={76} height={17} rx={5} />
      <text className={styles["targetText"]} x={px(x)} y={14.5} textAnchor="middle">
        Target {bandText(target)}
      </text>
    </g>
  );
}

type RowInput = {
  readonly frame: Frame;
  readonly row: StandingRow;
  readonly index: number;
  readonly target: number | null;
  readonly pointProps: (text: string) => PointProps;
};

function Row({ frame, row, index, target, pointProps }: Readonly<RowInput>): ReactNode {
  const cy = PAD.top + index * ROW_H + 38;
  const ty = PAD.top + index * ROW_H + 16;
  const [start, now] = [frame.x(row.start), frame.x(row.now)];
  return (
    <g data-c={row.module} className={styles["series"]}>
      <text className={styles["t1"]} x={PAD.left} y={ty}>
        {moduleName(row.module)}
      </text>
      <text className={styles["t2"]} x={frame.width - PAD.right} y={ty} textAnchor="end">
        {stateWords(row, target)}
      </text>
      <g className={styles["point"]} {...pointProps(standingTip(row, target))}>
        <rect
          className={styles["hit"]}
          x={PAD.left}
          y={cy - 16}
          width={frame.width - PAD.left - PAD.right}
          height={32}
        />
        {target !== null && target > row.now ? (
          <line className={styles["togo"]} x1={px(now)} x2={px(frame.x(target))} y1={cy} y2={cy} />
        ) : null}
        <line className={styles["range"]} x1={px(start)} x2={px(now)} y1={cy} y2={cy} />
        <circle className={styles["start"]} cx={px(start)} cy={cy} r={5.5} />
        <Marker module={row.module} x={now} y={cy} r={8} />
        <NowLabel frame={frame} x={now} y={cy} band={row.now} />
      </g>
    </g>
  );
}

/**
 * The band now, beside its marker on the side with room, so it never meets the Module's name
 * above the row (which starts at the left edge, where a band of 0 sits).
 */
function NowLabel({
  frame,
  x,
  y,
  band,
}: Readonly<{ frame: Frame; x: number; y: number; band: number }>): ReactNode {
  const roomRight = x < frame.width - PAD.right - 40;
  return (
    <text
      className={styles["t1"]}
      x={px(roomRight ? x + 14 : x - 14)}
      y={y + 4}
      textAnchor={roomRight ? "start" : "end"}
    >
      {bandText(band)}
    </text>
  );
}

function Speaking({ index }: Readonly<{ index: number }>): ReactNode {
  return (
    <g>
      <text className={styles["t1"]} x={PAD.left} y={PAD.top + index * ROW_H + 16}>
        Speaking
      </text>
      <text className={styles["t2"]} x={PAD.left} y={PAD.top + index * ROW_H + 42}>
        {PROGRESS.speakingSoon}
      </text>
    </g>
  );
}

function StandingSvg({
  width,
  rows,
  target,
  pointProps,
}: Readonly<{
  width: number;
  rows: readonly StandingRow[];
  target: number | null;
  pointProps: (text: string) => PointProps;
}>): ReactNode {
  const frame = frameOf(width, rows, target);
  return (
    <svg
      className={styles["svg"]}
      width={width}
      height={frame.height}
      viewBox={`0 0 ${String(width)} ${String(frame.height)}`}
      role="group"
      aria-label="Each Module's band from its start to now, against the target"
    >
      <Axis frame={frame} />
      {target === null ? null : <Target frame={frame} target={target} />}
      {rows.map((row, index) => (
        <Row key={row.module} {...{ frame, row, index, target, pointProps }} />
      ))}
      <Speaking index={rows.length} />
    </svg>
  );
}

function tableRows(rows: readonly StandingRow[], target: number | null): string[][] {
  const goal = target === null ? "Not set" : bandText(target);
  return [
    ...rows.map((row) => [
      moduleName(row.module),
      bandText(row.start),
      bandText(row.now),
      goal,
      target === null ? "" : target - row.now > 0 ? bandText(target - row.now) : "Reached",
    ]),
    ["Speaking", PROGRESS.speakingSoon, "", goal, ""],
  ];
}

export function StandingChart({
  rows,
  target,
}: Readonly<{ rows: readonly StandingRow[]; target: number | null }>): ReactNode {
  return (
    <ChartCard
      id="standing"
      title="Where you stand"
      lead="Each Module from where it started to where it is now, against your target."
      legend={
        <>
          <SwatchKey look="start" label="Started" />
          <SwatchKey look="now" label="Now" />
          {target === null ? null : <TargetKey label="Target" />}
        </>
      }
      summary={standingSummary(rows, target)}
      minWidth={290}
      table={
        <DataTable
          caption="Where you stand"
          head={["Module", "Started", "Now", "Target", "To go"]}
          rows={tableRows(rows, target)}
        />
      }
      draw={(width, pointProps) => (
        <StandingSvg width={width} rows={rows} target={target} pointProps={pointProps} />
      )}
    />
  );
}
