"use client";

import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { useId, useRef, useState, type ReactNode } from "react";

import { ModuleChip } from "@/components/brand/module-chip";
import { ModuleGlyph } from "@/components/brand/module-glyph";
import { Confetti } from "@/components/reveal/confetti";
import { CountUp } from "@/components/reveal/count-up";
import type { WritingResult, WritingTaskResult } from "@/modules/results";

import { KIND_NAMES, MODULE_NAMES } from "../../../tests/_words/test-words";
import { RESULT, timeWords, WRITING_RESULT, wordsAskedWords } from "../words";
import styles from "./result.module.css";
import writing from "./writing-result.module.css";

/**
 * A Writing Result before Marking (ticket 27; stories 120 and 127; prototype: Writing Result
 * without Marking): the hero with the words written, then for each task what the Student wrote
 * beside the Model Answer uploaded with the Test, the only ideal answer Solvix shows. Side by
 * side from 900 px; on a phone a "Your answer / Model Answer" switch (10.5). The same on every
 * Tier, nothing locked; an Express Mock says a short test cannot estimate a band. Marking comes
 * with ticket 31. Every text is shown as typed, never as HTML.
 */

/** Confetti after the words have counted up (11.1); small: writing is not a score. */
const BURST_AFTER = 1000;

/** A text with its paragraphs, split at blank lines. */
function Prose({ text }: Readonly<{ text: string }>): ReactNode {
  return (
    <div className={writing["prose"]}>
      {text
        .split(/\n\s*\n/)
        .filter((paragraph) => paragraph.trim() !== "")
        .map((paragraph, index) => (
          <p key={index}>{paragraph}</p>
        ))}
    </div>
  );
}

type Side = "yours" | "model";

function Yours({ task }: Readonly<{ task: WritingTaskResult }>): ReactNode {
  return (
    <>
      <p className={writing["about"]}>{wordsAskedWords(task.words, task.minWords)}</p>
      {task.answer.trim() === "" ? (
        <p className={writing["nothing"]}>{WRITING_RESULT.nothing}</p>
      ) : (
        <Prose text={task.answer} />
      )}
    </>
  );
}

function Model({ task }: Readonly<{ task: WritingTaskResult }>): ReactNode {
  return (
    <>
      <p className={writing["about"]}>{WRITING_RESULT.modelNote}</p>
      <Prose text={task.modelAnswer} />
    </>
  );
}

const SIDES: readonly (readonly [Side, string])[] = [
  ["yours", WRITING_RESULT.yours],
  ["model", WRITING_RESULT.model],
];

type SidesProps = {
  readonly id: string;
  readonly label: string;
  readonly side: Side;
  readonly onChoose: (side: Side) => void;
};

function SideTabs({ id, label, side, onChoose }: SidesProps): ReactNode {
  return (
    <div className={writing["seg"]} role="tablist" aria-label={WRITING_RESULT.which(label)}>
      {SIDES.map(([value, words]) => (
        <button
          key={value}
          id={`${id}-${value}-tab`}
          type="button"
          role="tab"
          aria-selected={side === value}
          aria-controls={`${id}-${value}`}
          onClick={() => {
            onChoose(value);
          }}
        >
          {words}
        </button>
      ))}
    </div>
  );
}

/** The Student's text and the Model Answer: a switch on a phone, side by side from 900 px. */
function Texts({ task, label }: Readonly<{ task: WritingTaskResult; label: string }>): ReactNode {
  const [side, setSide] = useState<Side>("yours");
  const id = useId();
  return (
    <div className={writing["texts"]}>
      <SideTabs id={id} label={label} side={side} onChoose={setSide} />
      {SIDES.map(([value, words]) => (
        <div
          key={value}
          id={`${id}-${value}`}
          className={writing["panel"]}
          role="tabpanel"
          aria-labelledby={`${id}-${value}-tab`}
          data-shown={side === value ? "" : undefined}
        >
          <h3 className={writing["side"]}>{words}</h3>
          {value === "yours" ? <Yours task={task} /> : <Model task={task} />}
        </div>
      ))}
    </div>
  );
}

function TaskCard({ task, title }: Readonly<{ task: WritingTaskResult; title: string }>) {
  const id = useId();
  return (
    <section className={styles["card"]} aria-labelledby={id}>
      <h2 id={id}>{title}</h2>
      <p className={writing["task"]}>{task.text}</p>
      <Texts task={task} label={task.name ?? WRITING_RESULT.yours} />
    </section>
  );
}

function Stat({ value, label }: Readonly<{ value: ReactNode; label: string }>): ReactNode {
  return (
    <div className={styles["stat"]}>
      <b>{value}</b>
      <span>{label}</span>
    </div>
  );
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

/** The time taken and, in a Module Mock, each task's words. */
function Stats({ result }: Readonly<{ result: WritingResult }>): ReactNode {
  return (
    <div className={styles["stats"]}>
      <Stat value={timeWords(result.secondsTaken)} label={RESULT.timeTaken} />
      {result.kind === "express"
        ? null
        : result.tasks.map((task) => (
            <Stat
              key={task.number}
              value={`${String(task.words)} ${WRITING_RESULT.words}`}
              label={task.name ?? WRITING_RESULT.yours}
            />
          ))}
    </div>
  );
}

function Hero({
  result,
  preview,
}: Readonly<{ result: WritingResult; preview: boolean }>): ReactNode {
  const burst = useRef<HTMLDivElement | null>(null);
  const express = result.kind === "express";
  const words = result.tasks.reduce((all, task) => all + task.words, 0);
  return (
    <section className={styles["hero"]} aria-labelledby="result-title">
      <Heading result={result} />
      <div ref={burst} className={styles["centre"]}>
        <p className={styles["bigscore"]} aria-label={`${String(words)} ${WRITING_RESULT.words}`}>
          <CountUp value={words} delay={250} />
          <small aria-hidden="true">{WRITING_RESULT.words}</small>
        </p>
        <p className={styles["kindLine"]}>
          {express ? WRITING_RESULT.expressLine : WRITING_RESULT.moduleLine}
        </p>
      </div>
      <Stats result={result} />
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
      {express ? <Confetti from={burst} size="small" delay={BURST_AFTER} /> : null}
    </section>
  );
}

type ViewProps = {
  readonly result: WritingResult;
  /** What leads the page: the link back to all Results unless given (an Admin's preview, ticket 29). */
  readonly top?: ReactNode;
};

export function WritingResultView({ result, top }: Readonly<ViewProps>): ReactNode {
  const express = result.kind === "express";
  return (
    <div className={styles["page"]}>
      {top ?? (
        <Link className={styles["back"]} href="/results">
          <ChevronLeft aria-hidden="true" strokeWidth={2.4} />
          {RESULT.back}
        </Link>
      )}
      <div className={styles["result"]} data-m="writing">
        <Hero result={result} preview={top !== undefined} />
        {result.tasks.map((task) => (
          <TaskCard
            key={task.number}
            task={task}
            title={express ? WRITING_RESULT.bothTitle : (task.name ?? WRITING_RESULT.bothTitle)}
          />
        ))}
      </div>
    </div>
  );
}
