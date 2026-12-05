"use client";

import { Maximize2 } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";

import { Dialog } from "@/components/dialog/dialog";
import { useMoreBelow } from "@/components/test/pane-fade";
import { WritingBox } from "@/components/test/writing-box";
import { BrowserImage } from "@/components/ui/browser-image";
import type { SheetTask } from "@/modules/attempts";

import { WRITING } from "./words";
import styles from "./writing.module.css";

/**
 * One Writing task in a running test (ticket 27; stories 109, 110 and 117; design system 10.10
 * `.w-task`): the brief beside the writing box from 760 px, above it on a phone, where it folds
 * away while the Student types and comes back with one tap. A Task 1's picture can be enlarged.
 * The picture comes by a short-lived address signed for this Attempt, never a public link.
 */

/** Below this width the brief sits above the box and folds away while typing (--bp-test). */
const PHONE = "(max-width: 759px)";

/** A picture's natural size is not known; these keep its shape while it loads. */
const PICTURE_SIZE = { width: 720, height: 480 } as const;

function Picture({ src, task }: Readonly<{ src: string; task: string }>): ReactNode {
  const [enlarged, setEnlarged] = useState(false);
  const alt = WRITING.picture(task);
  return (
    <figure className={styles["picture"]}>
      <BrowserImage src={src} alt={alt} unoptimized {...PICTURE_SIZE} />
      <button
        type="button"
        className={styles["tool"]}
        onClick={() => {
          setEnlarged(true);
        }}
      >
        <Maximize2 aria-hidden="true" strokeWidth={2.4} />
        {WRITING.enlarge}
      </button>
      <Dialog
        open={enlarged}
        onOpenChange={setEnlarged}
        title={WRITING.pictureTitle(task)}
        student
        still
      >
        <div className={styles["large"]}>
          <BrowserImage src={src} alt={alt} unoptimized {...PICTURE_SIZE} />
        </div>
      </Dialog>
    </figure>
  );
}

/** The task's text, a paragraph for each blank line. */
function TaskText({ text }: Readonly<{ text: string }>): ReactNode {
  return text
    .split(/\n\s*\n/)
    .filter((paragraph) => paragraph.trim() !== "")
    .map((paragraph, index) => (
      <p key={index} className={styles["text"]}>
        {paragraph}
      </p>
    ));
}

type BriefProps = {
  readonly task: SheetTask;
  readonly folded: boolean;
  readonly onFold: (folded: boolean) => void;
};

function Brief({ task, folded, onFold }: BriefProps): ReactNode {
  const pane = useRef<HTMLElement | null>(null);
  useMoreBelow(pane);
  const name = task.name ?? WRITING.yourTask;
  return (
    <section ref={pane} className={styles["brief"]} aria-label={name}>
      <div className={styles["in"]}>
        <div className={styles["foldbar"]}>
          <b>{name}</b>
          <button
            type="button"
            className={styles["tool"]}
            aria-expanded={!folded}
            onClick={() => {
              onFold(!folded);
            }}
          >
            {folded ? WRITING.showTask : WRITING.hideTask}
          </button>
        </div>
        <div className={styles["fold"]} hidden={folded}>
          <TaskText text={task.text} />
          {task.image === null ? null : <Picture src={task.image} task={name} />}
          <p className={styles["note"]}>{WRITING.minimum(task.minWords)}</p>
        </div>
      </div>
    </section>
  );
}

type WritingTaskProps = {
  readonly task: SheetTask;
  readonly shown: boolean;
  /** The tab that names it, in a Module Mock; null for an Express Mock's one task. */
  readonly tabId: string | null;
  readonly text: string;
  readonly onWrite: (number: number, text: string) => void;
};

export function taskPanelId(number: number): string {
  return `writing-task-${String(number)}`;
}

/** The brief folds only on a phone; it opens again when the screen becomes wide. */
function useFold(): readonly [boolean, (folded: boolean) => void] {
  const [folded, setFolded] = useState(false);
  useEffect(() => {
    const phone = window.matchMedia(PHONE);
    const widened = (): void => {
      if (!phone.matches) setFolded(false);
    };
    phone.addEventListener("change", widened);
    return () => {
      phone.removeEventListener("change", widened);
    };
  }, []);
  return [folded, setFolded];
}

export function WritingTask({ task, shown, tabId, text, onWrite }: WritingTaskProps): ReactNode {
  const [folded, setFolded] = useFold();
  return (
    <div
      id={taskPanelId(task.number)}
      className={styles["task"]}
      role={tabId === null ? undefined : "tabpanel"}
      aria-labelledby={tabId ?? undefined}
      data-shown={shown ? "" : undefined}
      inert={!shown}
      aria-hidden={shown ? undefined : true}
    >
      <Brief task={task} folded={folded} onFold={setFolded} />
      <section className={styles["edit"]}>
        <WritingBox
          id={`answer-${String(task.number)}`}
          label={WRITING.answer(task.name)}
          text={text}
          minWords={task.minWords}
          onChange={(value) => {
            onWrite(task.number, value);
          }}
          onFocus={() => {
            if (window.matchMedia(PHONE).matches) setFolded(true);
          }}
        />
      </section>
    </div>
  );
}
