"use client";

import { useEffect, useRef, type ReactNode, type RefObject } from "react";

import { useMoreBelow } from "@/components/test/pane-fade";
import { PassageText } from "@/components/test/passage-text";
import type { ReadingSheet } from "@/modules/attempts";

import { takeSelection, useTouchSelection } from "./highlighter";
import { QuestionGroups, type Answering } from "./question-groups";
import styles from "./reading.module.css";
import type { Highlights, Place } from "./reading-view";
import { HIGHLIGHT, PANES, passageName } from "./words";

/**
 * The Reading screen's body (ticket 20; stories 86 to 89; prototype: Reading test): the passage
 * and its questions side by side from 760 px, each scrolling on its own and fading at its foot
 * while there is more; on a phone two panes, one shown at a time, each keeping its place. A
 * Module Mock's passages are chosen above them. Nothing moves (11.4).
 */

export const PASSAGE_PANE = "passage-pane";
export const QUESTIONS_PANE = "questions-pane";

type BodyProps = {
  readonly sheet: ReadingSheet;
  readonly place: Place;
  readonly highlighting: boolean;
  readonly highlights: Highlights;
  readonly answering: Answering;
};

function PassageSwitch({ sheet, place }: Pick<BodyProps, "sheet" | "place">): ReactNode {
  if (sheet.passages.length < 2) return null;
  return (
    <div className={styles["band"]}>
      <div className={styles["passages"]} role="tablist" aria-label={PANES.passages}>
        {sheet.passages.map((passage, index) => (
          <button
            key={passage.title + String(index)}
            type="button"
            role="tab"
            aria-selected={place.passage === index}
            onClick={() => {
              place.choosePassage(index);
            }}
          >
            {passageName(index)}
          </button>
        ))}
      </div>
    </div>
  );
}

/** A pane back at its top when another passage is chosen, and only then. */
function useTopOnChange(pane: RefObject<HTMLElement | null>, passage: number): void {
  useEffect(() => {
    pane.current?.scrollTo({ top: 0 });
  }, [pane, passage]);
}

function PassagePane({ sheet, place, highlighting, highlights }: BodyProps): ReactNode {
  const pane = useRef<HTMLElement>(null);
  useMoreBelow(pane);
  useTouchSelection(pane, highlighting, highlights.add);
  useTopOnChange(pane, place.passage);
  const passage = sheet.passages[place.passage];
  const take = (): void => {
    if (highlighting) takeSelection(pane.current, highlights.add);
  };
  return (
    <section
      ref={pane}
      id={PASSAGE_PANE}
      className={styles["pane"]}
      data-on={place.pane === "passage" ? "" : undefined}
      aria-label={PANES.passage}
      tabIndex={0}
      onPointerUp={take}
      onKeyUp={take}
    >
      <div className={styles["in"]}>
        <p className={styles["note"]}>{highlighting ? HIGHLIGHT.on : HIGHLIGHT.off}</p>
        {passage === undefined ? null : (
          <PassageText
            passage={passage}
            index={place.passage}
            highlights={highlights.list}
            highlighting={highlighting}
            onRemove={highlights.remove}
            found={place.found}
          />
        )}
      </div>
    </section>
  );
}

function QuestionsPane({ sheet, place, answering }: BodyProps): ReactNode {
  const pane = useRef<HTMLElement>(null);
  useMoreBelow(pane);
  useTopOnChange(pane, place.passage);
  return (
    <section
      ref={pane}
      id={QUESTIONS_PANE}
      className={`${styles["pane"] ?? ""} ${styles["questions"] ?? ""}`}
      data-on={place.pane === "questions" ? "" : undefined}
      aria-label={PANES.questions}
      onFocus={(event) => {
        const question = event.target.closest("[data-question]");
        if (question !== null) place.setCurrent(Number(question.getAttribute("data-question")));
      }}
    >
      <div className={styles["in"]}>
        <QuestionGroups groups={sheet.passages[place.passage]?.groups ?? []} {...answering} />
      </div>
    </section>
  );
}

export function ReadingBody(props: BodyProps): ReactNode {
  return (
    <div className={styles["body"]}>
      <PassageSwitch sheet={props.sheet} place={props.place} />
      <div className={styles["panes"]}>
        <PassagePane {...props} />
        <QuestionsPane {...props} />
      </div>
    </div>
  );
}
