"use client";

import type { ReactNode } from "react";

import { bandText } from "@/lib/forms/band-tables";
import { PROGRESS_MODULES } from "@/lib/forms/progress";
import type { BandPoint } from "@/modules/progress";

import { bandsSummary, pointTip } from "../_parts/summaries";
import { chartDay, moduleName } from "../_parts/words";
import { ChartCard, type PointProps } from "./chart-card";
import styles from "./charts.module.css";
import { DataTable } from "./data-table";
import { Marker, ModuleKey, TargetKey } from "./marks";
import { bandBottom, halfBands, linear, px, timeDomain } from "./scale";
import { Axes, ChartSvg, Label } from "./svg-parts";

/**
 * Bands over time (story 144): a line chart to scale, bands up the side in half bands, dates
 * along the bottom, one line per Module in its colour with its own marker, a point per Module
 * Mock showing its Test and band, and the target as a labelled dashed line.
 */

const H = 310;
const PAD = { left: 40, right: 18, top: 18, bottom: 44 } as const;
const LABEL_ROOM = 48;
/** The widest scale, in bands, whose half bands are labelled too. */
const HALF_LABELS_UP_TO = 4;

type Frame = {
  readonly width: number;
  readonly x: (time: number) => number;
  readonly y: (band: number) => number;
  readonly bottom: number;
};

function frameOf(width: number, points: readonly BandPoint[], target: number | null): Frame {
  const bands = points.map((point) => point.band);
  const bottom = bandBottom(target === null ? bands : [...bands, target]);
  return {
    width,
    bottom,
    x: linear(timeDomain(points.map((point) => point.at.getTime())), [PAD.left, width - PAD.right]),
    y: linear([bottom, 9], [H - PAD.bottom, PAD.top]),
  };
}

function Grid({ frame }: Readonly<{ frame: Frame }>): ReactNode {
  return halfBands(frame.bottom).map((band) => (
    <g key={band}>
      <line
        className={band % 1 === 0 ? styles["grid"] : styles["grid2"]}
        x1={PAD.left}
        x2={frame.width - PAD.right}
        y1={px(frame.y(band))}
        y2={px(frame.y(band))}
      />
      {labelled(frame, band) ? (
        <text className={styles["t2"]} x={PAD.left - 7} y={px(frame.y(band) + 4)} textAnchor="end">
          {bandText(band)}
        </text>
      ) : null}
    </g>
  ));
}

/** Half bands get a label only on a short scale; a long one names whole bands, so it stays readable. */
function labelled(frame: Frame, band: number): boolean {
  return band % 1 === 0 || 9 - frame.bottom <= HALF_LABELS_UP_TO;
}

function Dates({
  frame,
  points,
}: Readonly<{ frame: Frame; points: readonly BandPoint[] }>): ReactNode {
  const base = H - PAD.bottom;
  const shown = points.reduce<{ x: number; day: string }[]>((kept, point) => {
    const last = kept.at(-1);
    const one = { x: frame.x(point.at.getTime()), day: chartDay(point.at) };
    const apart = last === undefined || (one.x - last.x > LABEL_ROOM && one.day !== last.day);
    return apart ? [...kept, one] : kept;
  }, []);
  return (
    <g>
      {points.map((point) => (
        <line
          key={point.attemptId}
          className={styles["axis"]}
          x1={px(frame.x(point.at.getTime()))}
          x2={px(frame.x(point.at.getTime()))}
          y1={base}
          y2={base + 4}
        />
      ))}
      {shown.map((one) => (
        <text
          key={`${one.day}-${String(one.x)}`}
          className={styles["t2"]}
          x={px(one.x)}
          y={base + 18}
          textAnchor="middle"
        >
          {one.day}
        </text>
      ))}
    </g>
  );
}

export function TargetLine({
  y,
  from,
  to,
  target,
}: Readonly<{ y: number; from: number; to: number; target: number }>): ReactNode {
  return (
    <g>
      <line className={styles["target"]} x1={from} x2={to} y1={px(y)} y2={px(y)} />
      <rect
        className={styles["targetBox"]}
        x={from + 6}
        y={px(y - 20)}
        width={76}
        height={17}
        rx={5}
      />
      <text className={styles["targetText"]} x={from + 12} y={px(y - 7.5)}>
        Target {bandText(target)}
      </text>
    </g>
  );
}

function Series({
  frame,
  points,
  pointProps,
}: Readonly<{
  frame: Frame;
  points: readonly BandPoint[];
  pointProps: (text: string) => PointProps;
}>): ReactNode {
  return PROGRESS_MODULES.map((module) => {
    const own = points.filter((point) => point.module === module);
    const path = own
      .map(
        (point, index) =>
          `${index === 0 ? "M" : "L"}${px(frame.x(point.at.getTime()))} ${px(frame.y(point.band))}`,
      )
      .join("");
    return (
      <g key={module} data-c={module} className={styles["series"]}>
        {own.length > 1 ? (
          <path className={`draw-in ${styles["line"] ?? ""}`} pathLength={1} d={path} />
        ) : null}
        {own.map((point) => (
          <g key={point.attemptId} className={styles["point"]} {...pointProps(pointTip(point))}>
            <circle
              className={styles["hit"]}
              cx={px(frame.x(point.at.getTime()))}
              cy={px(frame.y(point.band))}
              r={15}
            />
            <Marker module={module} x={frame.x(point.at.getTime())} y={frame.y(point.band)} />
          </g>
        ))}
      </g>
    );
  });
}

type SvgInput = {
  readonly width: number;
  readonly points: readonly BandPoint[];
  readonly target: number | null;
  readonly pointProps: (text: string) => PointProps;
  readonly ghost?: string;
};

export function BandsSvg({
  width,
  points,
  target,
  pointProps,
  ghost = "",
}: Readonly<SvgInput>): ReactNode {
  const frame = frameOf(width, points, target);
  const middle = PAD.left + (width - PAD.left - PAD.right) / 2;
  return (
    <ChartSvg width={width} height={H} label="Line chart of estimated Band Scores over time">
      <Grid frame={frame} />
      <Axes width={width} height={H} pad={PAD} />
      <Dates frame={frame} points={points} />
      <Label x={middle} y={H - 6}>
        Date of each Module Mock
      </Label>
      {target === null ? null : (
        <TargetLine y={frame.y(target)} from={PAD.left} to={width - PAD.right} target={target} />
      )}
      <Series frame={frame} points={points} pointProps={pointProps} />
      {ghost === "" ? null : (
        <Label x={middle} y={frame.y(5.5)} strong>
          {ghost}
        </Label>
      )}
    </ChartSvg>
  );
}

function bandsTable(points: readonly BandPoint[]): ReactNode {
  return (
    <DataTable
      caption="Bands over time"
      head={["Date", "Module", "Test", "Band (estimate)"]}
      rows={points.map((point) => [
        chartDay(point.at),
        moduleName(point.module),
        point.title,
        bandText(point.band),
      ])}
    />
  );
}

export function BandsChart({
  points,
  target,
}: Readonly<{ points: readonly BandPoint[]; target: number | null }>): ReactNode {
  const modules = PROGRESS_MODULES.filter((module) =>
    points.some((point) => point.module === module),
  );
  return (
    <ChartCard
      id="bands"
      span
      title="Bands over time"
      lead="One point for each Module Mock. Press or hover a point for its Test."
      legend={
        <>
          {modules.map((module) => (
            <ModuleKey key={module} module={module} />
          ))}
          {target === null ? null : <TargetKey label={`Target ${bandText(target)}`} />}
        </>
      }
      summary={bandsSummary(points)}
      minWidth={340}
      table={bandsTable(points)}
      draw={(width, pointProps) => (
        <BandsSvg width={width} points={points} target={target} pointProps={pointProps} />
      )}
    />
  );
}
