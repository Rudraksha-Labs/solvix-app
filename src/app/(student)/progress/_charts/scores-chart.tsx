"use client";

import type { ReactNode } from "react";

import { staggerStyle } from "@/lib/motion";
import { PROGRESS_MODULES } from "@/lib/forms/progress";
import type { ScorePoint } from "@/modules/progress";

import { scoresSummary, scoreTip } from "../_parts/summaries";
import { chartDay, moduleName } from "../_parts/words";
import { ChartCard, type PointProps } from "./chart-card";
import styles from "./charts.module.css";
import { DataTable } from "./data-table";
import { Marker, ModuleKey } from "./marks";
import { countSteps, linear, px } from "./scale";
import { ChartSvg, CountGrid, Label } from "./svg-parts";

/**
 * Express Mock scores over time (story 147), for a Student whose Tier gives no Band Score: a bar
 * for each Express Mock, oldest first, in its Module's colour with its marker under it; a Writing
 * Express Mock, which shows the Model Answer, is an empty dashed bar saying "no score".
 */

const H = 220;
const PAD = { left: 30, right: 10, top: 18, bottom: 44 } as const;
const SLOT_MIN = 46;
const BAR_MAX = 38;

type Frame = {
  readonly slot: number;
  readonly bar: number;
  readonly y: (value: number) => number;
  readonly steps: readonly number[];
};

function frameOf(width: number, points: readonly ScorePoint[]): Frame {
  const top = Math.max(1, ...points.map((point) => point.figure?.total ?? 0));
  const slot = (width - PAD.left - PAD.right) / Math.max(1, points.length);
  return {
    ...{ slot, steps: countSteps(top, 1) },
    bar: Math.min(BAR_MAX, slot * 0.6),
    y: linear([0, top], [H - PAD.bottom, PAD.top]),
  };
}

type Place = { readonly frame: Frame; readonly x: number; readonly index: number };

/** The scored bar with its "3/5", or the empty dashed bar saying "no score". */
function Score({ place, point }: Readonly<{ place: Place; point: ScorePoint }>): ReactNode {
  const { frame, x } = place;
  const { y } = frame;
  if (point.figure === null)
    return (
      <>
        <rect
          className={styles["noScore"]}
          x={px(x)}
          y={px(y(1))}
          width={px(frame.bar)}
          height={px(y(0) - y(1))}
          rx={4}
        />
        <Label x={x + frame.bar / 2} y={y(1) - 6}>
          no score
        </Label>
      </>
    );
  const { right, total } = point.figure;
  return (
    <>
      <rect
        className={`grow-up ${styles["scoreBar"] ?? ""}`}
        style={staggerStyle(place.index)}
        x={px(x)}
        y={px(y(right))}
        width={px(frame.bar)}
        height={px(Math.max(2, y(0) - y(right)))}
        rx={4}
      />
      <Label
        x={x + frame.bar / 2}
        y={y(right) - 6}
        strong
      >{`${String(right)}/${String(total)}`}</Label>
    </>
  );
}

type BarInput = {
  readonly frame: Frame;
  readonly point: ScorePoint;
  readonly index: number;
  readonly pointProps: (text: string) => PointProps;
};

function Bar({ frame, point, index, pointProps }: Readonly<BarInput>): ReactNode {
  const x = PAD.left + frame.slot * index + (frame.slot - frame.bar) / 2;
  const middle = x + frame.bar / 2;
  return (
    <g
      className={`${styles["point"] ?? ""} ${styles["bar"] ?? ""}`}
      data-c={point.module}
      {...pointProps(scoreTip(point))}
    >
      <Score place={{ frame, x, index }} point={point} />
      <g className={styles["series"]}>
        <Marker module={point.module} x={middle} y={H - PAD.bottom + 30} r={5} />
      </g>
      <Label x={middle} y={H - PAD.bottom + 17}>
        {chartDay(point.at)}
      </Label>
    </g>
  );
}

type SvgInput = {
  readonly width: number;
  readonly points: readonly ScorePoint[];
  readonly pointProps: (text: string) => PointProps;
};

function ScoresSvg({ width, points, pointProps }: Readonly<SvgInput>): ReactNode {
  const frame = frameOf(width, points);
  return (
    <ChartSvg width={width} height={H} label="Bar chart of Express Mock scores, oldest first">
      <CountGrid steps={frame.steps} y={frame.y} width={width} pad={PAD} />
      {points.map((point, index) => (
        <Bar key={point.attemptId} {...{ frame, point, index, pointProps }} />
      ))}
    </ChartSvg>
  );
}

function scoresTable(points: readonly ScorePoint[]): ReactNode {
  return (
    <DataTable
      caption="Express Mock scores"
      head={["Date", "Module", "Test", "Score"]}
      rows={points.map((point) => [
        chartDay(point.at),
        moduleName(point.module),
        point.title,
        point.figure === null
          ? "Model Answer shown"
          : `${String(point.figure.right)} of ${String(point.figure.total)}`,
      ])}
    />
  );
}

export function ScoresChart({ points }: Readonly<{ points: readonly ScorePoint[] }>): ReactNode {
  const modules = PROGRESS_MODULES.filter((module) =>
    points.some((point) => point.module === module),
  );
  return (
    <ChartCard
      id="scores"
      span
      title="Express Mock scores"
      legend={modules.map((module) => (
        <ModuleKey key={module} module={module} />
      ))}
      summary={scoresSummary(points)}
      minWidth={Math.max(300, PAD.left + PAD.right + points.length * SLOT_MIN)}
      table={scoresTable(points)}
      draw={(width, pointProps) => (
        <ScoresSvg width={width} points={points} pointProps={pointProps} />
      )}
    />
  );
}
