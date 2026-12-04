"use client";

import { useId, useState, type ReactNode } from "react";

import type { WritingTaskResult } from "@/modules/results";

import { WRITING_RESULT, wordsAskedWords } from "../words";
import writing from "./writing-result.module.css";

/**
 * A Writing task's two texts (ticket 27; prototype: Writing Result): the Student's own beside the
 * Model Answer uploaded with the Test, the only ideal answer Solvix shows. Side by side from
 * 900 px; on a phone a "Your answer / Model Answer" switch (10.5). Shown as typed, never as HTML.
 */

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
export function Texts({
  task,
  label,
}: Readonly<{ task: WritingTaskResult; label: string }>): ReactNode {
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

/** The task as the Student read it. */
export function TaskText({ text }: Readonly<{ text: string }>): ReactNode {
  return <p className={writing["task"]}>{text}</p>;
}
