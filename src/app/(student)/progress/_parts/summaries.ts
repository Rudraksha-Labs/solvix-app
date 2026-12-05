import { bandText } from "@/lib/forms/band-tables";
import { PROGRESS_MODULES, type ProgressKind } from "@/lib/forms/progress";
import type { BandPoint, ScorePoint, StandingRow, TypeRow, WeekCount } from "@/modules/progress";

import { plural } from "../../tests/_words/test-words";
import { chartDay, CRITERIA_NAMES, moduleName, typeName, weekDay } from "./words";

/**
 * The sentence under each chart, read by everyone and by screen readers (design system 10.21),
 * and each point's words on hover, press and focus. Pure.
 */

/** "Reading rose from 6.0 to 7.0 over 3 Module Mocks (17 Oct to 29 Nov)." */
export function bandsSummary(points: readonly BandPoint[]): string {
  return PROGRESS_MODULES.flatMap((module) => {
    const own = points.filter((point) => point.module === module);
    const [first] = own;
    const last = own.at(-1);
    if (first === undefined || last === undefined) return [];
    const name = moduleName(module);
    if (own.length === 1) return [`${name}: one Module Mock, band ${bandText(first.band)}.`];
    const moved =
      last.band > first.band
        ? `rose from ${bandText(first.band)} to ${bandText(last.band)}`
        : last.band < first.band
          ? `fell from ${bandText(first.band)} to ${bandText(last.band)}`
          : `stayed at ${bandText(first.band)}`;
    return [
      `${name} ${moved} over ${String(own.length)} Module Mocks (${chartDay(first.at)} to ${chartDay(last.at)}).`,
    ];
  }).join(" ");
}

export function pointTip(point: BandPoint): string {
  return `${moduleName(point.module)}: ${point.title}, ${chartDay(point.at)}. Band ${bandText(point.band)} (estimate)`;
}

function toGoWords(row: StandingRow, target: number | null): string {
  if (target === null) return "";
  return target - row.now > 0
    ? `, ${bandText(target - row.now)} below the target`
    : ", at the target";
}

/** "Reading is at 7.0, up from 6.0, at the target." */
export function standingSummary(rows: readonly StandingRow[], target: number | null): string {
  const lines = rows.map((row) => {
    const from =
      row.now === row.start
        ? ""
        : `, ${row.now > row.start ? "up" : "down"} from ${bandText(row.start)}`;
    return `${moduleName(row.module)} is at ${bandText(row.now)}${from}${toGoWords(row, target)}.`;
  });
  return [...lines, "Speaking is coming soon."].join(" ");
}

/** "Target reached", "0.5 to go", or nothing without a target. */
export function stateWords(row: StandingRow, target: number | null): string {
  if (target === null) return "";
  const gap = target - row.now;
  return gap <= 0 ? "Target reached" : `${bandText(gap)} to go`;
}

export function standingTip(row: StandingRow, target: number | null): string {
  const goal = target === null ? "" : ` Target ${bandText(target)}. ${stateWords(row, target)}.`;
  return `${moduleName(row.module)}: started at ${bandText(row.start)}, now ${bandText(row.now)} (estimate).${goal}`;
}

function shownCount(week: WeekCount, kind: ProgressKind | null): number {
  return (kind === "module" ? 0 : week.express) + (kind === "express" ? 0 : week.module);
}

export function weekTotal(week: WeekCount, kind: ProgressKind | null): number {
  return shownCount(week, kind);
}

/** "9 tests over 7 weeks, busiest in the week of 10 Nov." */
export function weeksSummary(weeks: readonly WeekCount[], kind: ProgressKind | null): string {
  const total = weeks.reduce((sum, week) => sum + shownCount(week, kind), 0);
  const busiest = [...weeks].sort((a, b) => shownCount(b, kind) - shownCount(a, kind))[0];
  const most =
    busiest === undefined || total === 0
      ? ""
      : `, busiest in the week of ${weekDay(busiest.start)}`;
  return `${plural(total, "test", "tests")} over ${plural(weeks.length, "week", "weeks")}${most}.`;
}

export function weekTip(week: WeekCount, kind: ProgressKind | null): string {
  const parts = [
    kind === "module" ? "" : plural(week.express, "Express Mock", "Express Mocks"),
    kind === "express" ? "" : plural(week.module, "Module Mock", "Module Mocks"),
  ].filter((part) => part !== "");
  return `Week of ${weekDay(week.start)}: ${parts.join(", ")}`;
}

/** "3 scored Express Mocks: from 3 of 5 on 24 Nov to 5 of 5 on 1 Dec." */
export function scoresSummary(points: readonly ScorePoint[]): string {
  const scored = points.flatMap((point) =>
    point.figure === null ? [] : [{ ...point, figure: point.figure }],
  );
  const [first] = scored;
  const last = scored.at(-1);
  if (first === undefined || last === undefined) return "No scored Express Mocks here.";
  const words = (point: typeof first) =>
    `${String(point.figure.right)} of ${String(point.figure.total)} on ${chartDay(point.at)}`;
  return `${plural(scored.length, "scored Express Mock", "scored Express Mocks")}: from ${words(first)} to ${words(last)}.`;
}

export function scoreTip(point: ScorePoint): string {
  const name = `${moduleName(point.module)}, ${chartDay(point.at)}`;
  if (point.figure === null) return `${name}: Model Answer shown, no score`;
  return `${name}: ${String(point.figure.right)} of ${String(point.figure.total)}`;
}

export function typesSummary(rows: readonly TypeRow[]): string {
  const [weakest] = rows;
  if (weakest === undefined) return "";
  return `Weakest: ${typeName(weakest.type)} in ${moduleName(weakest.module)}, ${String(weakest.right)} of ${String(weakest.total)} correct.`;
}

export function criteriaSummary(bands: readonly number[]): string {
  const lowest = bands.indexOf(Math.min(...bands));
  return `Averaged over your marked Writing Module Mocks. Lowest: ${CRITERIA_NAMES[lowest] ?? ""}.`;
}

/** A share as a whole percent. */
export function percent(right: number, total: number): number {
  return total === 0 ? 0 : Math.round((right / total) * 100);
}
