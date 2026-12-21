"use client";

import { ArrowLeft } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";

import { ModuleGlyph } from "@/components/brand/module-glyph";
import { Button } from "@/components/form/button";
import { clockWords } from "@/components/test/clock";
import { QuestionStrip } from "@/components/test/question-strip";
import { SavingSign } from "@/components/test/saving-sign";
import { Timer } from "@/components/test/timer";
import type { ThemeChoice } from "@/components/theme/theme";
import { ThemeSwitch } from "@/components/theme/theme-switch";

import { useEnding } from "./ending";
import { LeaveDialog, SubmitDialog } from "./finish-dialogs";
import styles from "./frame.module.css";
import type { Clock, Finishing, RunningTest } from "./use-attempt";
import { answeredWords, flaggedWords, SUBMIT, unanswered, unansweredWords } from "./words";

/**
 * The parts every running test shares (tickets 19, 20 and 25; design system 10.9 and 10.10):
 * the bar with "Leave test", the title with the saving sign, the timer and the theme switch; the
 * foot with the question strip, the count and Submit; and the Leave and Submit dialogs. The
 * Reading and Listening screens put their own body between them.
 */

export type Open = "none" | "leave" | "submit";

export type FrameFacts = {
  readonly title: string;
  readonly module: "reading" | "listening" | "writing";
  readonly minutes: number;
};

export type ChooseTheme = (choice: ThemeChoice) => Promise<unknown>;

export function FinishLine({ finishing }: Readonly<{ finishing: Finishing }>): ReactNode {
  if (finishing === "time-up") return <p className={styles["finishing"]}>{SUBMIT.timeUp}</p>;
  if (finishing !== "failed") return null;
  return (
    <p className={styles["finishing"]} role="alert">
      {SUBMIT.failed}
    </p>
  );
}

/** The time left at the moment it is asked, from the clock the server last gave. */
function useTimeLeftNow(clock: Clock): () => string {
  const heard = useRef({ clock, at: 0 });
  useEffect(() => {
    heard.current = { clock, at: performance.now() };
  }, [clock]);
  return () => {
    const passed = performance.now() - heard.current.at;
    return clockWords(heard.current.clock.deadline - heard.current.clock.now - passed);
  };
}

type BarProps = {
  readonly facts: FrameFacts;
  readonly run: RunningTest;
  readonly chooseTheme: ChooseTheme;
  readonly show: (open: Open) => void;
  readonly tools: ReactNode;
  /** A Listening timer waits for its recording (ticket 25): it shows the full length, still. */
  readonly held?: boolean;
  /** A timer of the screen's own in place of the test's (Listening, decision 247). */
  readonly timer?: ReactNode;
};

export function Bar(props: BarProps): ReactNode {
  const { facts, run, chooseTheme, show, tools } = props;
  return (
    <header className={styles["bar"]}>
      <button
        type="button"
        className={styles["tool"]}
        aria-label="Leave test"
        onClick={() => {
          show("leave");
        }}
      >
        <ArrowLeft aria-hidden="true" strokeWidth={2.4} />
      </button>
      <div className={styles["title"]}>
        <ModuleGlyph module={facts.module} />
        <div className={styles["titleWords"]}>
          <h1>{facts.title}</h1>
          <SavingSign status={run.state.status} />
        </div>
      </div>
      <div className={styles["right"]}>
        {props.timer ?? <TestTimer {...props} />}
        <span className={styles["theme"]}>
          <ThemeSwitch onChoose={chooseTheme} />
        </span>
      </div>
      {tools}
    </header>
  );
}

/** The test's own timer: the time left of the whole test, by the server's deadline. */
function TestTimer({ facts, run, show, held = false }: BarProps): ReactNode {
  return (
    <Timer
      deadline={held ? run.clock.now + facts.minutes * 60_000 : run.clock.deadline}
      serverNow={run.clock.now}
      minutes={facts.minutes}
      held={held}
      onZero={() => {
        show("none");
        void run.finish("time-up");
      }}
    />
  );
}

export type Counted = {
  readonly numbers: readonly number[];
  readonly missing: readonly number[];
  readonly flagged: readonly number[];
};

/** Where the strip stands: the flags, the current question, and going to one. */
export type StripPlace = {
  readonly flagged: ReadonlySet<number>;
  readonly current: number | null;
  readonly goTo: (number: number) => void;
};

type FootProps = {
  readonly run: RunningTest;
  readonly counted: Counted;
  readonly strip: StripPlace;
  /** The numbers the strip shows, when not every question is open yet (Listening, decision 215). */
  readonly only?: readonly number[];
  readonly onSubmit: () => void;
};

export function Foot({ run, counted, strip, only, onSubmit }: Readonly<FootProps>): ReactNode {
  const { numbers, missing } = counted;
  return (
    <footer className={styles["foot"]}>
      <QuestionStrip
        numbers={only ?? numbers}
        answered={new Set(numbers.filter((number) => !missing.includes(number)))}
        flagged={strip.flagged}
        current={strip.current}
        onGo={strip.goTo}
      />
      <span className={styles["count"]}>
        {answeredWords(numbers.length - missing.length, numbers.length)}
      </span>
      <FinishLine finishing={run.finishing} />
      <Button
        disabled={run.finishing === "submitting" || run.finishing === "time-up"}
        onClick={onSubmit}
      >
        {SUBMIT.submit}
      </Button>
    </footer>
  );
}

type DialogsProps = {
  readonly open: Open;
  readonly show: (open: Open) => void;
  readonly run: RunningTest;
  readonly counted: Counted;
  readonly timeLeft: string;
};

export function Dialogs({ open, show, run, counted, timeLeft }: Readonly<DialogsProps>): ReactNode {
  const router = useRouter();
  const { leaveTo } = useEnding();
  const close = (stillOpen: boolean): void => {
    if (!stillOpen) show("none");
  };
  return (
    <>
      <LeaveDialog
        open={open === "leave"}
        onOpenChange={close}
        onLeave={() => {
          router.push(leaveTo);
        }}
      />
      <SubmitDialog
        open={open === "submit"}
        onOpenChange={close}
        unanswered={unansweredWords(counted.missing, counted.numbers.length)}
        flagged={flaggedWords(counted.flagged)}
        timeLeft={timeLeft}
        pending={run.finishing === "submitting"}
        onSubmit={() => {
          void run.finish("submitting");
        }}
      />
    </>
  );
}

/** The questions, those not answered yet, and those still flagged. */
export function countOf(
  numbers: readonly number[],
  run: RunningTest,
  flagged: ReadonlySet<number>,
): Counted {
  return {
    numbers,
    missing: unanswered(numbers, run.state.answers),
    flagged: numbers.filter((number) => flagged.has(number)),
  };
}

type Shown = { readonly open: Open; readonly timeLeft: string };

/** Which dialog is open; the Submit one says the time left when it opened. */
export function useDialogs(clock: Clock): {
  readonly shown: Shown;
  readonly show: (open: Open) => void;
} {
  const [shown, setShown] = useState<Shown>({ open: "none", timeLeft: "" });
  const leftNow = useTimeLeftNow(clock);
  const show = (open: Open): void => {
    setShown((before) => ({
      open,
      timeLeft: open === "submit" ? leftNow() : before.timeLeft,
    }));
  };
  return { shown, show };
}
