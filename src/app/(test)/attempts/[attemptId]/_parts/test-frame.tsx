"use client";

import type { ReactNode } from "react";

import type { ReadingSheet, RecordingState, TestSheet } from "@/modules/attempts";

import { EndingContext, STUDENT_ENDING, type FrameEnding } from "./ending";
import {
  Bar,
  countOf,
  Dialogs,
  Foot,
  useDialogs,
  type ChooseTheme,
  type FrameFacts,
} from "./frame-parts";
import styles from "./frame.module.css";
import { ListeningFrame, type Deck, type RecordingActions } from "./listening-frame";
import { ReadingBody } from "./reading-body";
import { ScreenTools } from "./reading-tools";
import { useReadingScreen, type ReadingScreen } from "./reading-view";
import {
  useAttempt,
  type AttemptStart,
  type RunningTest,
  type SaveAction,
  type SubmitAction,
} from "./use-attempt";
import { sheetNumbers } from "./words";
import { WritingFrame } from "./writing-frame";

/**
 * The running test (tickets 19, 20, 25 and 27; stories 72 to 117; design system 10.9 and 10.10): it
 * fills the screen with no menus, Help button or credit line. The bar has "Leave test", the title
 * with the saving sign, the timer, the theme switch (which never ripples here) and the screen's
 * tools; the body is the Reading, Listening or Writing screen; the foot has the question strip, the
 * count and Submit. Nothing moves but the timer and the saving sign (`data-running-test`).
 */

export type ShownAttempt = AttemptStart &
  FrameFacts & {
    readonly sheet: TestSheet;
    /** The Test, for "Report a problem" when a recording cannot be played (ticket 41). */
    readonly testId?: string;
    /** Where a Listening recording is; null or left out for Reading. */
    readonly recording?: RecordingState | null;
  };

type FrameProps = {
  readonly attempt: ShownAttempt;
  readonly save: SaveAction;
  readonly submit: SubmitAction;
  readonly chooseTheme: ChooseTheme;
  /** Listening only: starting, reporting and cancelling the recording. */
  readonly recordingActions?: RecordingActions;
  /** Listening only, for tests: how the recordings are played. */
  readonly deck?: Deck;
  /** Where leaving and finishing go; a Student's Attempt by default (an Admin's preview, ticket 29). */
  readonly ending?: FrameEnding;
};

type BodyProps = {
  readonly sheet: ReadingSheet;
  readonly run: RunningTest;
  readonly screen: ReadingScreen;
};

function Body({ sheet, run, screen }: Readonly<BodyProps>): ReactNode {
  return (
    <main id="main" className={styles["body"]} tabIndex={-1}>
      <ReadingBody
        sheet={sheet}
        place={screen.place}
        highlighting={screen.highlighting}
        highlights={screen.highlights}
        answering={{
          answers: run.state.answers,
          onAnswer: run.answer,
          flagged: screen.flags.flagged,
          onFlag: screen.flags.flag,
          findParagraph: screen.place.findParagraph,
        }}
      />
    </main>
  );
}

type ReadingProps = Omit<FrameProps, "attempt" | "recordingActions" | "deck" | "ending"> & {
  readonly attempt: ShownAttempt & { readonly sheet: ReadingSheet };
};

function ReadingFrame({ attempt, save, submit, chooseTheme }: ReadingProps): ReactNode {
  const run = useAttempt(attempt, save, submit);
  const { shown, show } = useDialogs(run.clock);
  const screen = useReadingScreen(attempt.attemptId, attempt.sheet);
  const counted = countOf(sheetNumbers(attempt.sheet), run, screen.flags.flagged);
  return (
    <div className={styles["frame"]} data-running-test="" data-m={attempt.module}>
      <Bar
        facts={attempt}
        run={run}
        chooseTheme={chooseTheme}
        show={show}
        tools={<ScreenTools screen={screen} />}
      />
      <Body sheet={attempt.sheet} run={run} screen={screen} />
      <Foot
        run={run}
        counted={counted}
        strip={{ ...screen.flags, current: screen.place.current, goTo: screen.place.goTo }}
        onSubmit={() => {
          show("submit");
        }}
      />
      <Dialogs
        open={shown.open}
        show={show}
        run={run}
        counted={counted}
        timeLeft={shown.timeLeft}
      />
    </div>
  );
}

function Screens({ attempt, recordingActions, deck, ...rest }: FrameProps): ReactNode {
  const { sheet } = attempt;
  if (sheet.module === "reading") return <ReadingFrame attempt={{ ...attempt, sheet }} {...rest} />;
  if (sheet.module === "writing") return <WritingFrame attempt={{ ...attempt, sheet }} {...rest} />;
  if (recordingActions === undefined) throw new Error("A Listening test needs its actions.");
  return (
    <ListeningFrame
      attempt={{ ...attempt, sheet }}
      actions={recordingActions}
      deck={deck}
      {...rest}
    />
  );
}

export function TestFrame({ ending = STUDENT_ENDING, ...rest }: FrameProps): ReactNode {
  return (
    <EndingContext value={ending}>
      <Screens {...rest} />
    </EndingContext>
  );
}
