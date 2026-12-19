"use client";

import { Eye, Play, Smartphone } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

import type { ChooseTheme } from "@/app/(test)/attempts/[attemptId]/_parts/frame-parts";
import type { Deck } from "@/app/(test)/attempts/[attemptId]/_parts/recording/engine";
import { TestFrame } from "@/app/(test)/attempts/[attemptId]/_parts/test-frame";
import { ModuleChip } from "@/components/brand/module-chip";
import { Button } from "@/components/form/button";
import type { TestSheet } from "@/modules/attempts";

import bank from "../../../_parts/bank.module.css";
import { KIND_WORDS, MODULE_WORDS } from "../../../_parts/words";
import { PreviewResult } from "./preview-result";
import styles from "./preview.module.css";
import {
  previewStandIns,
  type PreviewAction,
  type PreviewAnswer,
  type PreviewModule,
  type StandIns,
} from "./stand-ins";
import { formAddress, PREVIEW, previewAddress } from "./words";

/**
 * An Admin's preview of a Test (ticket 29, story 225): a start step (the Module, the Test Kind and
 * the length, "Start the preview" and "Open at phone width"), then the very screens a Student
 * takes, with the server's part played in this browser, then the Result as a Student on the
 * highest Tier sees it. Only Submit reaches the server, once, to mark the answers; nothing is kept.
 */

export type PreviewTest = {
  readonly id: string;
  readonly title: string;
  readonly module: PreviewModule;
  readonly kind: "express" | "module";
  readonly minutes: number;
  readonly sheet: TestSheet;
};

type Props = {
  readonly test: PreviewTest;
  /** The highest Tier's name, from the Settings. */
  readonly tierName: string;
  readonly send: PreviewAction;
  readonly chooseTheme: ChooseTheme;
  /** For tests: how a Listening recording is played. */
  readonly deck?: Deck | undefined;
};

type Phase =
  | { readonly step: "start" }
  | { readonly step: "running"; readonly standIns: StandIns }
  | { readonly step: "result"; readonly answer: PreviewAnswer | null };

/** The answers, flags and highlights a past preview of this Test left in the browser. */
function forgetPast(attemptId: string): void {
  for (const kind of ["attempt", "flags", "highlights"])
    window.localStorage.removeItem(`solvix:${kind}:${attemptId}`);
}

function openAtPhoneWidth(testId: string): void {
  window.open(previewAddress(testId), "solvix-preview", "popup,width=390,height=844");
}

export function PreviewSign(): ReactNode {
  return (
    <span className={styles["sign"]}>
      <Eye aria-hidden="true" strokeWidth={2.2} />
      {PREVIEW.sign}
    </span>
  );
}

function Facts({ test }: Readonly<{ test: PreviewTest }>): ReactNode {
  return (
    <dl className={bank["dl"]}>
      <div>
        <dt>Module</dt>
        <dd className={bank["fact"]}>
          <ModuleChip module={test.module} />
          {MODULE_WORDS[test.module]}
        </dd>
      </div>
      <div>
        <dt>Test Kind</dt>
        <dd>{KIND_WORDS[test.kind]}</dd>
      </div>
      <div>
        <dt>Length</dt>
        <dd>{PREVIEW.length(test.minutes)}</dd>
      </div>
    </dl>
  );
}

function Start({ test, onStart }: Readonly<{ test: PreviewTest; onStart: () => void }>) {
  return (
    <section className={bank["card"]} aria-labelledby="pv-start">
      <h2 id="pv-start">{PREVIEW.startHead}</h2>
      <Facts test={test} />
      <p className={bank["hint"]}>{PREVIEW.kept}</p>
      <div className={styles["acts"]}>
        <Button variant="ink" onClick={onStart}>
          <Play aria-hidden="true" strokeWidth={2.2} />
          {PREVIEW.start}
        </Button>
        <Button
          variant="ghost"
          aria-describedby="pv-phone"
          onClick={() => {
            openAtPhoneWidth(test.id);
          }}
        >
          <Smartphone aria-hidden="true" strokeWidth={2.2} />
          {PREVIEW.phone}
        </Button>
      </div>
      <p id="pv-phone" className={bank["hint"]}>
        {PREVIEW.phoneHint}
      </p>
    </section>
  );
}

/** The admin frame cannot be reached behind the running test. */
function useAdminFrameInert(): void {
  useEffect(() => {
    const frame = document.querySelector('[data-frame="admin"]');
    frame?.setAttribute("inert", "");
    return () => {
      frame?.removeAttribute("inert");
    };
  }, []);
}

type RunningProps = Omit<Props, "send" | "tierName"> & {
  readonly standIns: StandIns;
  readonly onFinished: () => void;
};

function Running({ test, standIns, onFinished, chooseTheme, deck }: RunningProps): ReactNode {
  useAdminFrameInert();
  const attempt = {
    ...{ attemptId: `preview-${test.id}`, title: PREVIEW.frameTitle(test.title) },
    ...{ module: test.module, minutes: test.minutes, sheet: test.sheet },
    ...{ ...standIns.clock, answers: {}, recording: null },
  };
  const ending = { leaveTo: formAddress(test.id), leaveNote: PREVIEW.leaveNote, onFinished };
  return createPortal(
    <div className={styles["over"]}>
      <TestFrame
        {...{ attempt, chooseTheme, ending }}
        {...(deck === undefined ? {} : { deck })}
        save={standIns.save}
        submit={standIns.submit}
        recordingActions={standIns.recordingActions}
      />
    </div>,
    document.body,
  );
}

function standInsFor(test: PreviewTest, send: PreviewAction): StandIns {
  const { sheet } = test;
  const listening =
    sheet.module === "listening"
      ? {
          checkSeconds: sheet.checkSeconds,
          parts: sheet.parts.length,
          seconds: sheet.parts.reduce(
            (total, part) => total + part.recording.to - part.recording.from + sheet.checkSeconds,
            0,
          ),
        }
      : null;
  const now = () => Date.now();
  return previewStandIns({
    testId: test.id,
    module: test.module,
    minutes: test.minutes,
    listening,
    send,
    now,
  });
}

export function PreviewFrame({ test, tierName, send, chooseTheme, deck }: Props): ReactNode {
  const [phase, setPhase] = useState<Phase>({ step: "start" });
  const start = (): void => {
    forgetPast(`preview-${test.id}`);
    setPhase({ step: "running", standIns: standInsFor(test, send) });
  };
  if (phase.step === "start") return <Start test={test} onStart={start} />;
  if (phase.step === "result")
    return (
      <PreviewResult testId={test.id} answer={phase.answer} tierName={tierName} onAgain={start} />
    );
  const { standIns } = phase;
  const finished = (): void => {
    setPhase({ step: "result", answer: standIns.answered() });
  };
  return (
    <Running test={test} standIns={standIns} onFinished={finished} {...{ chooseTheme, deck }} />
  );
}
