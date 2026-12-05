"use client";

import { Headphones, TriangleAlert, Volume2 } from "lucide-react";
import type { ReactNode } from "react";

import { Button, ButtonLink } from "@/components/form/button";
import { clockWords } from "@/components/test/clock";
import { useTimeLeft } from "@/components/test/timer";
import type { ListeningSheet } from "@/modules/attempts";
import { Fill } from "@/components/ui/fill";

import { ReportButton } from "../../../../(student)/_help/report-button";

import styles from "./listening.module.css";
import { allLoaded, type Flow } from "./recording/flow";
import type { RecordingEngine, RecordingView } from "./recording/engine";
import type { Clock } from "./use-attempt";
import { checkingWords, LISTENING, placeWords, playingWords } from "./words";

/**
 * The Listening player (ticket 25; stories 97 to 104 and 108; design system 10.10 `.player`;
 * prototype: Listening test): above the questions on the Module's soft colour. The sound check,
 * then "Start the recording", then what is playing and how far through, with the volume and
 * nothing else; then the checking time. Nothing here can pause, rewind or skip. The bars beside
 * "playing" stand still (no bouncing, 11.4).
 */

type Engine = Pick<RecordingEngine, "playSample" | "heard" | "start" | "setVolume" | "retryCancel">;

function Volume({ view, engine }: Readonly<{ view: RecordingView; engine: Engine }>): ReactNode {
  return (
    <label className={styles["volume"]}>
      <span>
        <Volume2 aria-hidden="true" strokeWidth={2.4} />
        {LISTENING.volume}
      </span>
      <input
        type="range"
        min={0}
        max={100}
        value={view.volume}
        onChange={(event) => {
          engine.setVolume(Number(event.target.value));
        }}
      />
    </label>
  );
}

function SoundCheck({ view, engine }: Readonly<{ view: RecordingView; engine: Engine }>) {
  return (
    <>
      <h2>{LISTENING.checkTitle}</h2>
      <p>{LISTENING.checkText}</p>
      <Volume view={view} engine={engine} />
      <div className={styles["acts"]}>
        <Button variant="ghost" onClick={engine.playSample}>
          <Headphones aria-hidden="true" strokeWidth={2.4} />
          {LISTENING.playSample}
        </Button>
        <Button onClick={engine.heard}>{LISTENING.heard}</Button>
      </div>
      <p className={styles["status"]} role="status">
        {view.sampled ? LISTENING.sampled : ""}
      </p>
    </>
  );
}

type StartProps = {
  readonly title: string;
  readonly text: string;
  readonly button: string;
  readonly ready: boolean;
  readonly onStart: () => void;
};

function StartStep({ title, text, button, ready, onStart }: StartProps): ReactNode {
  return (
    <>
      <h2>{title}</h2>
      <p>{text}</p>
      <div className={styles["acts"]}>
        <Button disabled={!ready} onClick={onStart}>
          {button}
        </Button>
      </div>
      <p className={styles["status"]} role="status">
        {ready ? "" : LISTENING.loading}
      </p>
    </>
  );
}

/** Three still bars: a shape that says "sound", not a moving one. */
function Bars(): ReactNode {
  return (
    <span className={styles["bars"]} aria-hidden="true">
      <i />
      <i />
      <i />
    </span>
  );
}

function Playing({ view, engine }: Readonly<{ view: RecordingView; engine: Engine }>) {
  const { flow } = view;
  const share = flow.duration === null ? 0 : Math.min(1, flow.seconds / flow.duration);
  return (
    <>
      <h2>
        <Bars />
        {playingWords(flow.part, flow.parts)}
      </h2>
      <div
        className={styles["track"]}
        role="progressbar"
        aria-label={LISTENING.progress}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(share * 100)}
        aria-valuetext={placeWords(flow.seconds, flow.duration)}
      >
        <Fill share={share} />
      </div>
      <div className={styles["place"]}>
        <span>{placeWords(flow.seconds, flow.duration)}</span>
        <span>{LISTENING.once}</span>
      </div>
      {flow.waiting ? (
        <p className={styles["waiting"]} role="status">
          <TriangleAlert aria-hidden="true" strokeWidth={2.4} />
          {LISTENING.waiting}
        </p>
      ) : null}
      <Volume view={view} engine={engine} />
    </>
  );
}

function Checking({ clock }: Readonly<{ clock: Clock }>): ReactNode {
  const left = useTimeLeft({ deadline: clock.deadline, serverNow: clock.now, onZero: noop });
  return (
    <>
      <h2>{LISTENING.endedTitle}</h2>
      <p>{checkingWords(clockWords(left))}</p>
    </>
  );
}

function noop(): void {
  return;
}

function Broken({
  view,
  engine,
  testId,
}: Readonly<{ view: RecordingView; engine: Engine; testId: string | undefined }>) {
  const failed = view.cancel === "failed";
  return (
    <div className={styles["broken"]} role="alert">
      <h2>
        <TriangleAlert aria-hidden="true" strokeWidth={2.4} />
        {LISTENING.brokenTitle}
      </h2>
      {view.cancel === "done" ? <p>{LISTENING.brokenText}</p> : null}
      {view.cancel === "cancelling" ? <p>{LISTENING.cancelling}</p> : null}
      {failed ? <p>{LISTENING.cancelFailed}</p> : null}
      <div className={styles["acts"]}>
        {failed ? <Button onClick={engine.retryCancel}>{LISTENING.tryAgain}</Button> : null}
        <ButtonLink href="/tests" variant={failed ? "ghost" : "primary"}>
          {LISTENING.backToTests}
        </ButtonLink>
        <ReportButton spot={{ subject: "test", testId }} still />
      </div>
    </div>
  );
}

type StepProps = {
  readonly view: RecordingView;
  readonly engine: Engine;
  readonly clock: Clock;
  /** The Test, for "Report a problem" when the recording cannot be played (ticket 41). */
  readonly testId?: string | undefined;
};

function startable(flow: Flow): boolean {
  if (flow.phase === "ready") return allLoaded(flow);
  return flow.loaded[flow.part] === true;
}

function Step({ view, engine, clock, testId }: StepProps): ReactNode {
  const start = (): void => {
    void engine.start();
  };
  const ready = startable(view.flow);
  switch (view.flow.phase) {
    case "check":
      return <SoundCheck view={view} engine={engine} />;
    case "ready":
      return <StartStep {...LISTEN_READY} ready={ready} onStart={start} />;
    case "resume":
      return <StartStep {...LISTEN_RESUME} ready={ready} onStart={start} />;
    case "playing":
      return <Playing view={view} engine={engine} />;
    case "checking":
      return <Checking clock={clock} />;
    case "broken":
      return <Broken view={view} engine={engine} testId={testId} />;
  }
}

const LISTEN_READY = {
  title: LISTENING.readyTitle,
  text: LISTENING.readyText,
  button: LISTENING.start,
} as const;

const LISTEN_RESUME = {
  title: LISTENING.resumeTitle,
  text: LISTENING.resumeText,
  button: LISTENING.carryOn,
} as const;

type PlayerProps = StepProps & {
  readonly sheet: ListeningSheet;
  readonly mount: (part: number) => (element: HTMLElement | null) => void;
};

/** Each video part's place: YouTube's player under a cover that takes every click. */
function Videos({ sheet, mount, view }: Pick<PlayerProps, "sheet" | "mount" | "view">) {
  const { flow } = view;
  return sheet.parts.map((part, index) =>
    part.recording.kind === "youtube" ? (
      <div
        key={part.recording.videoId + String(index)}
        className={styles["video"]}
        data-on={flow.phase === "playing" && flow.part === index ? "" : undefined}
        aria-hidden="true"
      >
        <div ref={mount(index)} className={styles["frameSpot"]} />
        <div className={styles["cover"]} data-cover="" />
      </div>
    ) : null,
  );
}

export function Player({ sheet, mount, ...step }: PlayerProps): ReactNode {
  return (
    <section className={styles["player"]} aria-label={LISTENING.player}>
      <div className={styles["in"]}>
        <Step {...step} />
        <Videos sheet={sheet} mount={mount} view={step.view} />
      </div>
    </section>
  );
}
