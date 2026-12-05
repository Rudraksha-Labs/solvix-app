"use client";

import { useRouter } from "next/navigation";
import type { ReactNode } from "react";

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
import { hasStarted } from "./recording/flow";
import type { Deck, RecordingActions } from "./recording/engine";
import { useFlags, type Flags } from "./reading-view";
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
 * timer is held at the Test's length until the recording starts, then follows the server's clock;
 * when the last part ends, the server brings the deadline forward to the checking time and the
 * page submits at zero as any test does. A recording that cannot be played before it ever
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

/** The clock the page shows: the Test's whole length while the recording waits to start. */
function shownClock(clock: Clock, held: boolean, minutes: number): Clock {
  return held ? { deadline: clock.now + minutes * 60_000, now: clock.now } : clock;
}

type Screen = {
  readonly run: RunningTest;
  readonly recording: Recording;
  readonly held: boolean;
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
    dialogs: useDialogs(shownClock(run.clock, held, attempt.minutes)),
    flags,
    place: useListeningPlace(flags.flagged),
  };
}

function Body({ props, screen }: Readonly<{ props: ListeningProps; screen: Screen }>): ReactNode {
  const { attempt } = props;
  const { run, recording, flags } = screen;
  return (
    <main id="main" className={`${styles["body"] ?? ""} ${listening["body"] ?? ""}`} tabIndex={-1}>
      <Player
        sheet={attempt.sheet}
        mount={recording.mount}
        view={recording.view}
        engine={recording.engine}
        clock={run.clock}
        testId={attempt.testId}
      />
      {recording.view.flow.phase === "broken" ? null : (
        <ListeningQuestions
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
  readonly screen: Screen;
  readonly counted: Counted;
  readonly show: (open: Open) => void;
};

/** The foot, gone with the questions when the recording could not be played. */
function ListeningFoot({ screen, counted, show }: FootProps): ReactNode {
  if (screen.recording.view.flow.phase === "broken") return null;
  return (
    <Foot
      run={screen.run}
      counted={counted}
      strip={screen.place}
      onSubmit={() => {
        show("submit");
      }}
    />
  );
}

export function ListeningFrame(props: ListeningProps): ReactNode {
  const { attempt } = props;
  const screen = useScreen(props);
  const { run, dialogs } = screen;
  const counted = countOf(sheetNumbers(attempt.sheet), run, screen.flags.flagged);
  return (
    <div className={styles["frame"]} data-running-test="" data-m={attempt.module}>
      <Bar
        facts={attempt}
        run={run}
        chooseTheme={props.chooseTheme}
        show={dialogs.show}
        tools={null}
        held={screen.held}
      />
      <Body props={props} screen={screen} />
      <ListeningFoot screen={screen} counted={counted} show={dialogs.show} />
      <Dialogs
        open={dialogs.shown.open}
        show={dialogs.show}
        run={run}
        counted={counted}
        timeLeft={dialogs.shown.timeLeft}
      />
    </div>
  );
}
