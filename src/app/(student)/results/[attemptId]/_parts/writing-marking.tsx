"use client";

import { Check, CheckCheck, Clock, Info, TriangleAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, type ReactNode } from "react";

import { Stamp } from "@/components/brand/stamp";
import { Fill } from "@/components/ui/fill";
import { WrappedPiece } from "@/components/ui/wrapped-piece";
import { bandText } from "@/lib/forms/band-tables";
import type { CommentPoint, CriterionMarking, TaskMarking } from "@/modules/marking";
import type { WritingTaskResult } from "@/modules/results";

import {
  bandChangedWords,
  bandsLockedText,
  detailsInTaskLockedText,
  detailsLockedText,
  MARKING,
} from "../writing-words";
import styles from "./result.module.css";
import marking from "./writing-marking.module.css";
import { TaskText, Texts } from "./writing-texts";

/**
 * The Marking on a Writing Result (ticket 31; stories 128 to 133 and 274; design system 10.11
 * Criterion box and Being prepared; prototype: Writing Result with Marking). Each task's four
 * Criteria are four boxes, two per row from 700 px and one on a phone, each with its estimated
 * band, a nine-band meter, the counted facts and, at the detailed depth, what went well, what
 * went wrong and a quote. Nothing here is ever an AI-written answer.
 */

/** How often a waiting Result asks the server again; slower once it is late. */
const WATCH_MS = { preparing: 5000, delayed: 20_000 } as const;
const BANDS = 9;

/** Asks the server for the page again while the Marking is not ready (story 131). */
export function MarkingWatch({ state }: Readonly<{ state: "preparing" | "delayed" }>): ReactNode {
  const router = useRouter();
  useEffect(() => {
    const timer = setInterval(() => {
      router.refresh();
    }, WATCH_MS[state]);
    return () => {
      clearInterval(timer);
    };
  }, [router, state]);
  return null;
}

function Points({ points, good }: Readonly<{ points: readonly CommentPoint[]; good: boolean }>) {
  const Icon = good ? Check : TriangleAlert;
  return points.map((point, index) => (
    <div key={index} className={marking[good ? "good" : "hold"]}>
      <Icon aria-hidden="true" strokeWidth={3} />
      <p>
        <b>{good ? MARKING.wentWell : MARKING.wentWrong}</b> {point.text}
      </p>
      {point.quote.trim() === "" ? null : (
        <blockquote className={marking["quote"]}>
          <span>{MARKING.fromText}</span>
          {`“${point.quote}”`}
        </blockquote>
      )}
    </div>
  ));
}

function CriterionBox({ criterion }: Readonly<{ criterion: CriterionMarking }>): ReactNode {
  const id = useId();
  const band = bandText(criterion.band);
  const commented = criterion.wentWell.length + criterion.wentWrong.length > 0;
  return (
    <section className={marking["crit"]} aria-labelledby={id}>
      <div className={marking["head"]}>
        <h3 id={id}>{criterion.name}</h3>
        <span className={marking["band"]} aria-label={`Estimated band ${band}`}>
          {band}
        </span>
        <span
          className={`${styles["meter"] ?? ""} ${marking["nine"] ?? ""}`}
          role="img"
          aria-label={`Band ${band} of 9`}
        >
          <Fill share={criterion.band / BANDS} />
        </span>
      </div>
      <ul className={marking["facts"]} aria-label={MARKING.counted}>
        {criterion.facts.map((fact) => (
          <li key={fact}>{fact}</li>
        ))}
      </ul>
      {commented ? (
        <div className={marking["said"]}>
          <Points points={criterion.wentWell} good />
          <Points points={criterion.wentWrong} good={false} />
        </div>
      ) : null}
    </section>
  );
}

type MarkedTaskProps = {
  readonly task: WritingTaskResult;
  readonly marked: TaskMarking;
  /** The Tier the details come with, when this Result's copy did not include them. */
  readonly detailsWith: string | null;
};

/** An Admin's change of this task's band, with their reason as plain text (story 134). */
function BandChanged({ change }: Readonly<{ change: NonNullable<TaskMarking["change"]> }>) {
  return (
    <div className={marking["changed"]}>
      <Info aria-hidden="true" strokeWidth={2.4} />
      <p>
        <b>{bandChangedWords(change)}</b> {MARKING.changeReason} <span>{change.reason}</span>
      </p>
    </div>
  );
}

/** A marked task: its band, the four Criterion boxes, then its texts. */
export function MarkedTask({ task, marked, detailsWith }: MarkedTaskProps): ReactNode {
  const id = useId();
  const name = task.name ?? MARKING.texts;
  return (
    <section className={styles["card"]} aria-labelledby={id}>
      <div className={marking["taskhead"]}>
        <h2 id={id}>{name}</h2>
        {marked.checked ? (
          <span className={marking["checked"]}>
            <CheckCheck aria-hidden="true" strokeWidth={2.4} />
            {MARKING.checkedTwice}
          </span>
        ) : null}
        <Stamp small module="writing" label={MARKING.taskStamp} value={bandText(marked.band)} />
      </div>
      {marked.change === null ? null : <BandChanged change={marked.change} />}
      <p className={marking["note"]}>{marked.floor ?? MARKING.taskNote}</p>
      <div className={marking["grid"]}>
        {marked.criteria.map((criterion) => (
          <CriterionBox key={criterion.name} criterion={criterion} />
        ))}
      </div>
      {detailsWith === null ? null : (
        <WrappedPiece
          title={MARKING.detailsInTaskTitle}
          text={detailsInTaskLockedText(detailsWith)}
        />
      )}
      <h3 className={marking["textsTitle"]}>{MARKING.texts}</h3>
      <TaskText text={task.text} />
      <Texts task={task} label={name} />
    </section>
  );
}

/** While Marking is under way: the steps, the current one pulsing, and shapes of what comes. */
export function WhatIsComing({
  delayed,
  tasks,
}: Readonly<{ delayed: boolean; tasks: readonly string[] }>): ReactNode {
  return (
    <section className={styles["card"]} aria-labelledby="coming-title">
      <h2 id="coming-title">{MARKING.coming}</h2>
      <ul className={marking["steps"]}>
        <li>
          <Check aria-hidden="true" strokeWidth={3} />
          <span>{MARKING.received}</span>
        </li>
        <li>
          <Clock className="pulse" aria-hidden="true" strokeWidth={2.6} />
          <span>{delayed ? MARKING.queued : MARKING.markingEach}</span>
        </li>
      </ul>
      {tasks.map((name) => (
        <div key={name} className={marking["shape"]} aria-hidden="true">
          <b>{name}</b>
          <span className="shimmer" data-w="long" />
          <span className="shimmer" data-w="short" />
          <span className="shimmer" data-w="mid" />
        </div>
      ))}
    </section>
  );
}

/** A Module Mock whose copy had no Writing Marking: what it would show, wrapped (10.13). */
export function MarkingWouldShow({
  bandsWith,
  detailsWith,
}: Readonly<{ bandsWith: string; detailsWith: string | null }>): ReactNode {
  return (
    <section className={styles["card"]} aria-labelledby="would-show-title">
      <h2 id="would-show-title">{MARKING.wouldShow}</h2>
      <div className={marking["locks"]}>
        <WrappedPiece title={MARKING.bandsTitle} text={bandsLockedText(bandsWith)} />
        {detailsWith === null ? null : (
          <WrappedPiece title={MARKING.detailsTitle} text={detailsLockedText(detailsWith)} />
        )}
      </div>
      <p className={marking["note"]}>{MARKING.modelOnEveryTier}</p>
    </section>
  );
}
