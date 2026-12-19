"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

import { useMoreBelow } from "@/components/test/pane-fade";
import type { ListeningSheet } from "@/modules/attempts";

import type { StripPlace } from "./frame-parts";
import styles from "./listening.module.css";
import { QuestionGroups, type Answering } from "./question-groups";
import readingStyles from "./reading.module.css";
import { useScrollTo } from "./reading-view";
import { PANES, partName } from "./words";

/**
 * The Listening screen's questions (ticket 25; stories 100, 105 to 107): the groups of every
 * part that has started (decision 215: a later part's questions wait for its start), in one pane
 * under the player, each part under its name when there are several, scrolling on its
 * own and fading at its foot while there is more. They use the Reading screen's Question Types
 * and look (decision 133: a chosen answer is violet, never the Module's colour, green or red).
 */

export type ListeningPlace = StripPlace & { readonly setCurrent: (number: number) => void };

/** The current question and going to one from the strip; the flags come from the frame. */
export function useListeningPlace(flagged: ReadonlySet<number>): ListeningPlace {
  const [spot, setSpot] = useState<{
    readonly current: number | null;
    readonly target: { readonly number: number } | null;
  }>({ current: null, target: null });
  useScrollTo(spot.target);
  return {
    flagged,
    current: spot.current,
    setCurrent: (current) => {
      setSpot((before) => ({ ...before, current }));
    },
    goTo: (number) => {
      setSpot({ current: number, target: { number } });
    },
  };
}

const partIdOf = (index: number): string => `listening-part-${String(index + 1)}`;

/** A part that has just started comes into view by itself (decision 215), without taking focus. */
function useShowNewPart(open: number): void {
  useEffect(() => {
    if (open > 1) document.getElementById(partIdOf(open - 1))?.scrollIntoView({ block: "start" });
  }, [open]);
}

type QuestionsProps = {
  /** How many parts have started: only their questions are drawn (decision 215). */
  readonly open: number;
  readonly sheet: ListeningSheet;
  readonly place: ListeningPlace;
  readonly answering: Answering;
};

export function ListeningQuestions({ open, sheet, place, answering }: QuestionsProps): ReactNode {
  const pane = useRef<HTMLElement>(null);
  useMoreBelow(pane);
  useShowNewPart(open);
  const named = sheet.parts.length > 1;
  return (
    <section
      ref={pane}
      className={`${readingStyles["pane"] ?? ""} ${styles["questions"] ?? ""}`}
      data-on=""
      aria-label={PANES.questions}
      onFocus={(event) => {
        const question = event.target.closest("[data-question]");
        if (question !== null) place.setCurrent(Number(question.getAttribute("data-question")));
      }}
    >
      <div className={readingStyles["in"]}>
        {sheet.parts.slice(0, open).map((part, index) => (
          <section
            key={index}
            id={partIdOf(index)}
            className={readingStyles["in"]}
            aria-label={partName(index)}
          >
            {named ? <h2 className={styles["partName"]}>{partName(index)}</h2> : null}
            <QuestionGroups groups={part.groups} {...answering} />
          </section>
        ))}
      </div>
    </section>
  );
}
