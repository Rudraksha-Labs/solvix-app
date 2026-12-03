"use client";

import { ArrowLeft } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";

import { ModuleGlyph } from "@/components/brand/module-glyph";
import { Button } from "@/components/form/button";
import { clockWords } from "@/components/test/clock";
import { SavingSign } from "@/components/test/saving-sign";
import { Timer } from "@/components/test/timer";
import type { ThemeChoice } from "@/components/theme/theme";
import { ThemeSwitch } from "@/components/theme/theme-switch";
import type { ReadingSheet } from "@/modules/attempts";

import { LeaveDialog, SubmitDialog } from "./finish-dialogs";
import styles from "./frame.module.css";
import { SheetView } from "./sheet-view";
import {
  useAttempt,
  type AttemptStart,
  type Clock,
  type Finishing,
  type RunningTest,
  type SaveAction,
  type SubmitAction,
} from "./use-attempt";
import { answeredWords, sheetNumbers, SUBMIT, unanswered, unansweredWords } from "./words";

/**
 * The running test (ticket 19; stories 72 to 82; design system 10.9 and 10.10): it fills the
 * screen with no menus, Help button or credit line. The bar has "Leave test", the title with the
 * saving sign, the timer and the theme switch (which never ripples here); the foot has the count
 * and Submit. Nothing moves but the timer and the saving sign (`data-running-test`).
 */

export type ShownAttempt = AttemptStart & {
  readonly title: string;
  readonly module: "reading";
  readonly minutes: number;
  readonly sheet: ReadingSheet;
};

type FrameProps = {
  readonly attempt: ShownAttempt;
  readonly save: SaveAction;
  readonly submit: SubmitAction;
  readonly chooseTheme: (choice: ThemeChoice) => Promise<unknown>;
};

type Open = "none" | "leave" | "submit";

function FinishLine({ finishing }: Readonly<{ finishing: Finishing }>): ReactNode {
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
  readonly attempt: ShownAttempt;
  readonly run: RunningTest;
  readonly chooseTheme: FrameProps["chooseTheme"];
  readonly show: (open: Open) => void;
};

function Bar({ attempt, run, chooseTheme, show }: Readonly<BarProps>): ReactNode {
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
        <ModuleGlyph module={attempt.module} />
        <div className={styles["titleWords"]}>
          <h1>{attempt.title}</h1>
          <SavingSign status={run.state.status} />
        </div>
      </div>
      <div className={styles["right"]}>
        <Timer
          deadline={run.clock.deadline}
          serverNow={run.clock.now}
          minutes={attempt.minutes}
          onZero={() => {
            show("none");
            void run.finish("time-up");
          }}
        />
        <span className={styles["theme"]}>
          <ThemeSwitch onChoose={chooseTheme} />
        </span>
      </div>
    </header>
  );
}

type Counted = { readonly numbers: readonly number[]; readonly missing: readonly number[] };

type FootProps = {
  readonly run: RunningTest;
  readonly counted: Counted;
  readonly onSubmit: () => void;
};

function Foot({ run, counted, onSubmit }: Readonly<FootProps>): ReactNode {
  const { numbers, missing } = counted;
  return (
    <footer className={styles["foot"]}>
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

function Dialogs({ open, show, run, counted, timeLeft }: Readonly<DialogsProps>): ReactNode {
  const router = useRouter();
  const close = (stillOpen: boolean): void => {
    if (!stillOpen) show("none");
  };
  return (
    <>
      <LeaveDialog
        open={open === "leave"}
        onOpenChange={close}
        onLeave={() => {
          router.push("/");
        }}
      />
      <SubmitDialog
        open={open === "submit"}
        onOpenChange={close}
        unanswered={unansweredWords(counted.missing, counted.numbers.length)}
        timeLeft={timeLeft}
        pending={run.finishing === "submitting"}
        onSubmit={() => {
          void run.finish("submitting");
        }}
      />
    </>
  );
}

/** The questions and those not answered yet. */
function countOf(sheet: ReadingSheet, answers: Readonly<Record<number, string>>): Counted {
  const numbers = sheetNumbers(sheet);
  return { numbers, missing: unanswered(numbers, answers) };
}

type Shown = { readonly open: Open; readonly timeLeft: string };

/** Which dialog is open; the Submit one says the time left when it opened. */
function useDialogs(clock: Clock): { readonly shown: Shown; readonly show: (open: Open) => void } {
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

export function TestFrame({ attempt, save, submit, chooseTheme }: FrameProps): ReactNode {
  const run = useAttempt(attempt, save, submit);
  const { shown, show } = useDialogs(run.clock);
  const counted = countOf(attempt.sheet, run.state.answers);
  return (
    <div className={styles["frame"]} data-running-test="" data-m={attempt.module}>
      <Bar attempt={attempt} run={run} chooseTheme={chooseTheme} show={show} />
      <main id="main" className={styles["body"]} tabIndex={-1}>
        <SheetView sheet={attempt.sheet} answers={run.state.answers} onAnswer={run.answer} />
      </main>
      <Foot
        run={run}
        counted={counted}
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
