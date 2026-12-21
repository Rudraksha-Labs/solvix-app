"use client";

import { useRouter } from "next/navigation";
import type { ReactNode } from "react";

import { useTimeLeft } from "@/components/test/timer";

import type { ListeningSheet, RecordingState } from "@/modules/attempts";

import {
  Bar,
  countOf,
  Dialogs,
  Foot,
  useDialogs,
  type ChooseTheme,
  type Counted,
  type FrameFacts,
  type Open,
} from "./frame-parts";
import styles from "./frame.module.css";
import { ListeningQuestions, useListeningPlace, type ListeningPlace } from "./listening-body";
import listening from "./listening.module.css";
import { Player } from "./player";
import { hasStarted, stepTime } from "./recording/flow";
import type { Deck, RecordingActions } from "./recording/engine";
import { useFlags, type Flags } from "./reading-view";
import { StepTimer } from "./step-timer";
import { BROWSER_DECK, useRecording, type Recording } from "./recording/use-recording";
import {
  useAttempt,
  type AttemptStart,
  type Clock,
  type RunningTest,
  type SaveAction,
  type SubmitAction,
} from "./use-attempt";
import { sheetNumbers } from "./words";

export type { Deck, RecordingActions } from "./recording/engine";

/**
 * A running Listening test (ticket 25; stories 97 to 108; prototype: Listening test): the bar and
 * foot every test has, the player above the questions, and the questions scrolling under it. The
 * bar's timer shows only the part playing or its checking time, and the foot counts only the
 * questions open so far (decision 247); the test still ends by the server's deadline, which waits
 * until the recording starts.
 * Each part is followed by 30 seconds of checking time, and a part's questions show only once it
 * has started (decision 215); after the last checking time the page submits at zero as any test
 * does. A recording that cannot be played before it ever
 * started leaves only the player's message: the Attempt is cancelled.
 */

type ListeningProps = {
  readonly attempt: AttemptStart &
    FrameFacts & {
      readonly sheet: ListeningSheet;
      readonly testId?: string;
      readonly recording?: RecordingState | null;
    };
  readonly save: SaveAction;
  readonly submit: SubmitAction;
  readonly chooseTheme: ChooseTheme;
  readonly actions: RecordingActions;
  readonly deck?: Deck | undefined;
};

const NOT_STARTED: RecordingState = { started: false, place: null, ended: false };

function useListening({ attempt, actions, deck }: ListeningProps, run: RunningTest): Recording {
  const router = useRouter();
  return useRecording({
    attemptId: attempt.attemptId,
    sheet: attempt.sheet,
    initial: attempt.recording ?? NOT_STARTED,
    deck: deck ?? BROWSER_DECK,
    ports: {
      actions,
      onClock: run.heardClock,
      onClosed: () => {
        router.replace(`/results/${attempt.attemptId}`);
      },
    },
  });
}

/** The Test's whole length in seconds: each part, then its checking time (decision 215). */
function lengthOf(sheet: ListeningSheet): number {
  return sheet.parts.reduce(
    (total, part) => total + part.recording.to - part.recording.from + sheet.checkSeconds,
    0,
  );
}

/** The clock the page shows: the Test's whole length while the recording waits to start. */
function shownClock(clock: Clock, held: boolean, seconds: number): Clock {
  return held ? { deadline: clock.now + seconds * 1000, now: clock.now } : clock;
}

/** The sheet with only the parts that have started (decision 215). */
function openSheet(sheet: ListeningSheet, open: number): ListeningSheet {
  return { ...sheet, parts: sheet.parts.slice(0, open) };
}

type Screen = {
  readonly run: RunningTest;
  readonly recording: Recording;
  readonly held: boolean;
  /** The timer waits at the Test's length: the sound has not started (decision 219). */
  readonly untimed: boolean;
  /** How many parts have started. */
  readonly open: number;
  readonly dialogs: ReturnType<typeof useDialogs>;
  readonly flags: Flags;
  readonly place: ListeningPlace;
};

/** Everything the Listening screen keeps track of, for one Attempt. */
function useScreen(props: ListeningProps): Screen {
  const { attempt } = props;
  const run = useAttempt(attempt, props.save, props.submit);
  const recording = useListening(props, run);
  const held = !hasStarted(recording.view.flow);
  const flags = useFlags(attempt.attemptId);
  return {
    run,
    recording,
    held,
    untimed: !recording.view.timed,
    open: held ? 0 : recording.view.flow.part + 1,
    dialogs: useDialogs(shownClock(run.clock, !recording.view.timed, lengthOf(attempt.sheet))),
    flags,
    place: useListeningPlace(flags.flagged),
  };
}

function Body({ props, screen }: Readonly<{ props: ListeningProps; screen: Screen }>): ReactNode {
  const { attempt } = props;
  const { run, recording, flags } = screen;
  return (
    <main
      id="main"
      className={`${styles["body"] ?? ""} ${listening["body"] ?? ""}`}
      data-alone={screen.held ? "" : undefined}
      tabIndex={-1}
    >
      <Player
        sheet={attempt.sheet}
        mount={recording.mount}
        view={recording.view}
        engine={recording.engine}
        clock={run.clock}
        testId={attempt.testId}
      />
      {/* The sound check and the start step are a page of their own (decision 208): the
          questions show only once the recording has started. */}
      {screen.held || recording.view.flow.phase === "broken" ? null : (
        <ListeningQuestions
          open={screen.open}
          sheet={attempt.sheet}
          place={screen.place}
          answering={{
            answers: run.state.answers,
            onAnswer: run.answer,
            flagged: flags.flagged,
            onFlag: flags.flag,
            findParagraph: () => undefined,
          }}
        />
      )}
    </main>
  );
}

type FootProps = {
  readonly sheet: ListeningSheet;
  readonly screen: Screen;
  readonly counted: Counted;
  readonly show: (open: Open) => void;
};

/** The foot, gone with the questions: before the recording starts, and when it cannot play. */
function ListeningFoot({ sheet, screen, counted, show }: FootProps): ReactNode {
  if (screen.held || screen.recording.view.flow.phase === "broken") return null;
  return (
    <Foot
      run={screen.run}
      counted={counted}
      only={sheetNumbers(openSheet(sheet, screen.open))}
      strip={screen.place}
      onSubmit={() => {
        show("submit");
      }}
    />
  );
}

/**
 * The questions counted: all of them for the Submit dialog, and only the parts started so far
 * for the foot's "3 of 20 answered" (decision 247).
 */
function countsOf(sheet: ListeningSheet, screen: Screen): { all: Counted; open: Counted } {
  const { run, flags } = screen;
  return {
    all: countOf(sheetNumbers(sheet), run, flags.flagged),
    open: countOf(sheetNumbers(openSheet(sheet, screen.open)), run, flags.flagged),
  };
}

/** The test ends at the server's deadline, though the bar shows only the step's time. */
function useEndAtDeadline(screen: Screen): void {
  const { run, dialogs } = screen;
  useTimeLeft({
    deadline: run.clock.deadline,
    serverNow: run.clock.now,
    held: screen.untimed,
    onZero: () => {
      dialogs.show("none");
      void run.finish("time-up");
    },
  });
}

export function ListeningFrame(props: ListeningProps): ReactNode {
  const { attempt } = props;
  const screen = useScreen(props);
  const { run, dialogs } = screen;
  useEndAtDeadline(screen);
  const counted = countsOf(attempt.sheet, screen);
  return (
    <div className={styles["frame"]} data-running-test="" data-m={attempt.module}>
      <Bar
        facts={attempt}
        run={run}
        chooseTheme={props.chooseTheme}
        show={dialogs.show}
        tools={null}
        timer={<StepTimer time={stepTime(screen.recording.view.flow)} />}
      />
      <Body props={props} screen={screen} />
      <ListeningFoot
        sheet={attempt.sheet}
        screen={screen}
        counted={counted.open}
        show={dialogs.show}
      />
      <Dialogs
        open={dialogs.shown.open}
        show={dialogs.show}
        run={run}
        counted={counted.all}
        timeLeft={dialogs.shown.timeLeft}
      />
    </div>
  );
}
