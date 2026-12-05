"use client";

import { Clock } from "lucide-react";
import Link from "next/link";
import { useRef, type ReactNode } from "react";

import { ModuleChip } from "@/components/brand/module-chip";
import { ModuleGlyph } from "@/components/brand/module-glyph";
import { Stamp } from "@/components/brand/stamp";
import { ButtonLink } from "@/components/form/button";
import { Confetti } from "@/components/reveal/confetti";
import { CountUp } from "@/components/reveal/count-up";
import { TIERS_PAGE } from "@/components/ui/tier-badge";
import { LockNote } from "@/components/ui/wrapped-piece";
import { bandText } from "@/lib/forms/band-tables";
import type { MarkingView } from "@/modules/marking";
import type { WritingResult } from "@/modules/results";

import { KIND_NAMES, MODULE_NAMES } from "../../../tests/_words/test-words";
import { RESULT, timeWords, WRITING_RESULT } from "../words";
import {
  MARKING,
  markingComesWith,
  preparingText,
  savedWords,
  taskStatWords,
  writingBandLine,
} from "../writing-words";
import styles from "./result.module.css";
import marking from "./writing-marking.module.css";
import { stageOf, type WritingShown } from "./writing-shown";

/**
 * A Writing Result's hero (tickets 27 and 31; prototype: Writing Result, with and without
 * Marking): the words written before Marking; the estimated Writing band landing like a stamp
 * when it is ready, labelled an estimate (DS-7); a dashed stamp with bobbing dots while it is
 * being prepared or late; a wrapped "?.?" when the Tier has no Marking.
 */

/** Confetti after the words have counted up, or after the stamp lands (11.1). */
const BURST_AFTER = { words: 1000, stamp: 720 } as const;

type Ready = Extract<MarkingView, { state: "ready" }>;

function Stat({ value, label }: Readonly<{ value: ReactNode; label: string }>): ReactNode {
  return (
    <div className={styles["stat"]}>
      <b>{value}</b>
      <span>{label}</span>
    </div>
  );
}

function taskName(result: WritingResult, index: number): string {
  return result.tasks[index]?.name ?? WRITING_RESULT.yours;
}

/** The Module and kind, the title, and whether the clock submitted it. */
function Heading({ result }: Readonly<{ result: WritingResult }>): ReactNode {
  return (
    <>
      <span className={styles["shape"]} aria-hidden="true">
        <ModuleGlyph module="writing" />
      </span>
      <span className={styles["shape"]} data-second="true" aria-hidden="true">
        <ModuleGlyph module="writing" />
      </span>
      <p className={styles["who"]}>
        <ModuleChip module="writing" />
        <span>{`${MODULE_NAMES.writing} · ${KIND_NAMES[result.kind]}`}</span>
      </p>
      <h1 id="result-title">{result.title}</h1>
      {result.submittedBy === "clock" ? <p className={styles["clock"]}>{RESULT.clock}</p> : null}
    </>
  );
}

/** Before Marking, or without it: the words written, each task's words and the time. */
function Words({ result, preview }: Readonly<{ result: WritingResult; preview: boolean }>) {
  const express = result.kind === "express";
  const words = result.tasks.reduce((all, task) => all + task.words, 0);
  return (
    <>
      <p className={styles["bigscore"]} aria-label={`${String(words)} ${WRITING_RESULT.words}`}>
        <CountUp value={words} delay={250} />
        <small aria-hidden="true">{WRITING_RESULT.words}</small>
      </p>
      <p className={styles["kindLine"]}>
        {express ? WRITING_RESULT.expressLine : WRITING_RESULT.moduleLine}
      </p>
      <div className={styles["stats"]}>
        <Stat value={timeWords(result.secondsTaken)} label={RESULT.timeTaken} />
        {express
          ? null
          : result.tasks.map((task, index) => (
              <Stat
                key={task.number}
                value={`${String(task.words)} ${WRITING_RESULT.words}`}
                label={taskName(result, index)}
              />
            ))}
      </div>
      {express ? (
        <p className={styles["note"]}>
          {RESULT.expressNote}
          {preview ? null : (
            <>
              {" "}
              <Link href="/tests">{RESULT.openTests}</Link>
            </>
          )}
        </p>
      ) : null}
    </>
  );
}

function WordStats({ result, saved }: Readonly<{ result: WritingResult; saved: boolean }>) {
  return (
    <div className={styles["stats"]}>
      {result.tasks.map((task, index) => (
        <Stat
          key={task.number}
          value={`${String(task.words)} ${WRITING_RESULT.words}`}
          label={saved ? savedWords(taskName(result, index)) : taskName(result, index)}
        />
      ))}
    </div>
  );
}

type LockedProps = { result: WritingResult; tier: string; preview: boolean };

/** Without Marking on the Tier: the wrapped band and the way to the Tiers (not in a view-only). */
function Locked({ result, tier, preview }: Readonly<LockedProps>): ReactNode {
  return (
    <>
      <Stamp look="wrapped" module="writing" label={MARKING.bandLabel} value="?.?" />
      <LockNote>{markingComesWith(tier)}</LockNote>
      <p className={styles["kindLine"]}>{MARKING.lockedLine}</p>
      <WordStats result={result} saved={false} />
      {preview ? null : <ButtonLink href={TIERS_PAGE}>{RESULT.seeTiers}</ButtonLink>}
    </>
  );
}

function Preparing({
  result,
  late,
  preview,
}: Readonly<{ result: WritingResult; late: boolean; preview: boolean }>) {
  return (
    <>
      <div className={marking["prep"]}>
        <div className={marking["prepStamp"]} aria-hidden="true">
          <div className={marking["dots"]}>
            <i className="bob" />
            <i className="bob" />
            <i className="bob" />
          </div>
        </div>
        <span className={marking["tag"]} role="status" data-late={late ? "" : undefined}>
          {late ? <Clock aria-hidden="true" strokeWidth={2.8} /> : null}
          {late ? MARKING.delayedTag : MARKING.preparingTag}
        </span>
      </div>
      <p className={styles["kindLine"]}>{late ? MARKING.delayedLine : MARKING.preparingLine}</p>
      <p className={marking["wait"]}>
        {late ? MARKING.delayedText : preparingText(result.tasks.length)}
      </p>
      <WordStats result={result} saved />
      {late && !preview ? (
        <ButtonLink href="/results" variant="ghost">
          {MARKING.goResults}
        </ButtonLink>
      ) : null}
    </>
  );
}

/** The lowest Criterion over both tasks, the first one on a tie. */
function lowest(ready: Ready): string {
  const all = ready.tasks.flatMap((task) => task.criteria);
  return [...all].sort((one, other) => one.band - other.band)[0]?.name ?? "";
}

function Band({
  result,
  ready,
  target,
}: Readonly<{ result: WritingResult; ready: Ready; target: number | null }>) {
  return (
    <>
      <span
        className={styles["landing"]}
        aria-label={`${MARKING.bandLabel} ${bandText(ready.band)}`}
      >
        <span className={`${styles["ring"] ?? ""} ring-out`} aria-hidden="true" />
        <Stamp
          look="hero"
          module="writing"
          label={MARKING.bandLabel}
          value={<CountUp value={ready.band} step={0.5} decimals={1} delay={350} />}
        />
      </span>
      <p className={styles["estimate"]}>{RESULT.estimate}</p>
      <p className={styles["kindLine"]}>{writingBandLine(ready.band, target, lowest(ready))}</p>
      <div className={styles["stats"]}>
        {ready.tasks.map((task, index) => (
          <Stat
            key={task.place}
            value={bandText(task.band)}
            label={taskStatWords(taskName(result, index), result.tasks[index]?.words ?? 0)}
          />
        ))}
      </div>
      <p className={styles["note"]}>{MARKING.averageNote}</p>
    </>
  );
}

type HeroProps = {
  readonly result: WritingResult;
  readonly shown: WritingShown;
  readonly preview: boolean;
};

function Centre({ result, shown, preview }: HeroProps): ReactNode {
  const stage = stageOf(result, shown);
  const { marking: view } = result;
  if (view?.state === "ready") return <Band result={result} ready={view} target={shown.target} />;
  if (stage === "preparing" || stage === "delayed")
    return <Preparing result={result} late={stage === "delayed"} preview={preview} />;
  if (stage === "locked")
    return <Locked result={result} tier={shown.comesWith.marking ?? ""} preview={preview} />;
  return <Words result={result} preview={preview} />;
}

function celebrated(result: WritingResult, target: number | null): "big" | "mid" | "small" | null {
  if (result.kind === "express") return "small";
  if (result.marking?.state !== "ready") return null;
  const { band } = result.marking;
  if (target !== null && band >= target) return "big";
  return band >= 6 ? "mid" : "small";
}

export function WritingHero({ result, shown, preview }: HeroProps): ReactNode {
  const burst = useRef<HTMLDivElement | null>(null);
  const size = celebrated(result, shown.target);
  const after = result.kind === "express" ? BURST_AFTER.words : BURST_AFTER.stamp;
  return (
    <section className={styles["hero"]} aria-labelledby="result-title">
      <Heading result={result} />
      <div ref={burst} className={styles["centre"]}>
        <Centre result={result} shown={shown} preview={preview} />
      </div>
      {size === null ? null : <Confetti from={burst} size={size} delay={after} />}
    </section>
  );
}
