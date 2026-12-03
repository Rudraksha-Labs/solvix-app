"use client";

import { Highlighter } from "lucide-react";
import type { ReactNode } from "react";

import { takeSelection } from "./highlighter";
import styles from "./reading.module.css";
import { PASSAGE_PANE, QUESTIONS_PANE } from "./reading-body";
import type { Pane, Place, ReadingScreen } from "./reading-view";
import { HIGHLIGHT, PANES } from "./words";

/**
 * The Reading screen's tools in the test bar (design system 10.10 `.tbtn` and `.seg`): on a phone
 * the switch between the passage and the questions (one tap, story 87), and Highlight, pressed
 * while it is on (story 88). From 760 px both panes show, so the switch is hidden.
 */

const SWITCH: readonly { readonly pane: Pane; readonly words: string; readonly id: string }[] = [
  { pane: "passage", words: PANES.passage, id: PASSAGE_PANE },
  { pane: "questions", words: PANES.questions, id: QUESTIONS_PANE },
];

type ToolsProps = {
  readonly place: Place;
  readonly highlighting: boolean;
  readonly onHighlight: () => void;
};

export function ReadingTools({ place, highlighting, onHighlight }: ToolsProps): ReactNode {
  return (
    <div className={styles["tools"]}>
      <div className={styles["seg"]} role="tablist" aria-label={PANES.show}>
        {SWITCH.map((one) => (
          <button
            key={one.pane}
            type="button"
            role="tab"
            aria-selected={place.pane === one.pane}
            aria-controls={one.id}
            onClick={() => {
              place.choosePane(one.pane);
            }}
          >
            {one.words}
          </button>
        ))}
      </div>
      <button
        type="button"
        className={styles["highlight"]}
        aria-pressed={highlighting}
        onClick={onHighlight}
      >
        <Highlighter aria-hidden="true" strokeWidth={2.2} />
        <span>{HIGHLIGHT.tool}</span>
      </button>
    </div>
  );
}

/** The tools for this screen; turning Highlight on also marks the words already selected. */
export function ScreenTools({ screen }: Readonly<{ screen: ReadingScreen }>): ReactNode {
  return (
    <ReadingTools
      place={screen.place}
      highlighting={screen.highlighting}
      onHighlight={() => {
        if (!screen.highlighting)
          takeSelection(document.getElementById(PASSAGE_PANE), screen.highlights.add);
        screen.toggleHighlighting();
      }}
    />
  );
}
