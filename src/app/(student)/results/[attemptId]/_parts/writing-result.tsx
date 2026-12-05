"use client";

import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { useId, type ReactNode } from "react";

import { ButtonLink } from "@/components/form/button";
import { TIERS_PAGE } from "@/components/ui/tier-badge";
import type { WritingResult, WritingTaskResult } from "@/modules/results";

import { RESULT, WRITING_RESULT } from "../words";
import { seeTierWords } from "../writing-words";
import styles from "./result.module.css";
import markingStyles from "./writing-marking.module.css";
import { WritingHero } from "./writing-hero";
import { MarkedTask, MarkingWatch, MarkingWouldShow, WhatIsComing } from "./writing-marking";
import { NOTHING_SHOWN, stageOf, type WritingShown } from "./writing-shown";
import { TaskText, Texts } from "./writing-texts";

/**
 * A Writing Result (tickets 27 and 31; stories 120, 127 to 133 and 274; prototype: Writing
 * Result, with and without Marking). Before or without Marking: for each task the Student's text
 * beside the Model Answer, the only ideal answer Solvix shows. With Marking: being prepared (the
 * texts shown while it waits, the page asking again by itself), delayed, or ready with each
 * task's four Criterion boxes; what the copy did not include is wrapped, with its Tier named from
 * the Settings. An Express Mock is the same on every Tier, nothing locked.
 */

function TaskCard({ task, title }: Readonly<{ task: WritingTaskResult; title: string }>) {
  const id = useId();
  return (
    <section className={styles["card"]} aria-labelledby={id}>
      <h2 id={id}>{title}</h2>
      <TaskText text={task.text} />
      <Texts task={task} label={task.name ?? WRITING_RESULT.yours} />
    </section>
  );
}

function TextCards({ result }: Readonly<{ result: WritingResult }>): ReactNode {
  const express = result.kind === "express";
  return result.tasks.map((task) => (
    <TaskCard
      key={task.number}
      task={task}
      title={express ? WRITING_RESULT.bothTitle : (task.name ?? WRITING_RESULT.bothTitle)}
    />
  ));
}

type MarkedProps = { result: WritingResult; shown: WritingShown; preview: boolean };

function Marked({ result, shown, preview }: Readonly<MarkedProps>) {
  const { marking } = result;
  if (marking?.state !== "ready") return null;
  const detailsWith = result.locked.detailed ? shown.comesWith.details : null;
  return (
    <>
      {result.tasks.map((task, index) => {
        const marked = marking.tasks[index];
        return marked === undefined ? null : (
          <MarkedTask key={task.number} task={task} marked={marked} detailsWith={detailsWith} />
        );
      })}
      {detailsWith === null || preview ? null : (
        <div className={markingStyles["after"]}>
          <ButtonLink href={TIERS_PAGE}>{seeTierWords(detailsWith)}</ButtonLink>
        </div>
      )}
    </>
  );
}

function Cards({ result, shown, preview }: Readonly<MarkedProps>) {
  const stage = stageOf(result, shown);
  if (stage === "ready") return <Marked result={result} shown={shown} preview={preview} />;
  const names = result.tasks.map((task) => task.name ?? WRITING_RESULT.yours);
  return (
    <>
      {stage === "preparing" || stage === "delayed" ? (
        <>
          <MarkingWatch state={stage} />
          <WhatIsComing delayed={stage === "delayed"} tasks={names} />
        </>
      ) : null}
      {stage === "locked" ? (
        <MarkingWouldShow
          bandsWith={shown.comesWith.marking ?? ""}
          detailsWith={shown.comesWith.details}
        />
      ) : null}
      <TextCards result={result} />
    </>
  );
}

type ViewProps = {
  readonly result: WritingResult;
  /** The target and the Tiers locked parts come with; none in an Admin's preview. */
  readonly shown?: WritingShown;
  /** What leads the page: the link back to all Results unless given (an Admin's preview, ticket 29). */
  readonly top?: ReactNode;
  /** A retake's comparison with last time, first, and its offer to take it again, last (ticket 35). */
  readonly retake?: { readonly lead: ReactNode; readonly end: ReactNode };
};

export function WritingResultView({
  result,
  shown = NOTHING_SHOWN,
  top,
  retake,
}: ViewProps): ReactNode {
  return (
    <div className={styles["page"]}>
      {top ?? (
        <Link className={styles["back"]} href="/results">
          <ChevronLeft aria-hidden="true" strokeWidth={2.4} />
          {RESULT.back}
        </Link>
      )}
      <div className={styles["result"]} data-m="writing">
        {retake?.lead}
        <WritingHero result={result} shown={shown} preview={top !== undefined} />
        <Cards result={result} shown={shown} preview={top !== undefined} />
        {retake?.end}
      </div>
    </div>
  );
}
