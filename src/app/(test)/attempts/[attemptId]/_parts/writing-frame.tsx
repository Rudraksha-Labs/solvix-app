"use client";

import { Check, TriangleAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";

import { countWords } from "@/lib/writing";
import type { SheetTask, WritingSheet } from "@/modules/attempts";

import { useEnding } from "./ending";
import { LeaveDialog, SubmitDialog } from "./finish-dialogs";
import {
  Bar,
  FinishLine,
  useDialogs,
  type ChooseTheme,
  type FrameFacts,
  type Open,
} from "./frame-parts";
import { Button } from "@/components/form/button";
import styles from "./frame.module.css";
import {
  useAttempt,
  type AttemptStart,
  type RunningTest,
  type SaveAction,
  type SubmitAction,
} from "./use-attempt";
import { SUBMIT, taskSubmitWords, taskTabWords, WRITING, WRITING_TIMING, wordsWord } from "./words";
import writing from "./writing.module.css";
import { taskPanelId, WritingTask } from "./writing-task";

/**
 * A running Writing test (ticket 27; stories 109 to 117; prototype: Writing test): the bar every
 * test has, with a tab for each task in a Module Mock (Task 1 and Task 2 under one timer, each tab
 * showing its words); the task beside the box; the foot with each task's words and Submit. The
 * text is saved through the Attempts module when typing stops and every few seconds. Nothing
 * moves but the timer and the saving sign (11.4).
 */

type WritingProps = {
  readonly attempt: AttemptStart & FrameFacts & { readonly sheet: WritingSheet };
  readonly save: SaveAction;
  readonly submit: SubmitAction;
  readonly chooseTheme: ChooseTheme;
};

const tabIdOf = (number: number): string => `writing-tab-${String(number)}`;

type TabsProps = {
  readonly tasks: readonly SheetTask[];
  readonly words: readonly number[];
  readonly current: number;
  readonly onChoose: (index: number) => void;
};

function TaskTabs({ tasks, words, current, onChoose }: TabsProps): ReactNode {
  if (tasks.length < 2) return null;
  return (
    <div className={writing["tabs"]} role="tablist" aria-label={WRITING.tasks}>
      {tasks.map((task, index) => (
        <button
          key={task.number}
          id={tabIdOf(task.number)}
          type="button"
          role="tab"
          aria-selected={index === current}
          aria-controls={taskPanelId(task.number)}
          data-empty={(words[index] ?? 0) === 0 ? "" : undefined}
          onClick={() => {
            onChoose(index);
          }}
        >
          {taskTabWords(task.name ?? WRITING.yourTask, words[index] ?? 0)}
        </button>
      ))}
    </div>
  );
}

function Summary({ tasks, words }: Pick<TabsProps, "tasks" | "words">): ReactNode {
  return (
    <ul className={writing["summary"]}>
      {tasks.map((task, index) => {
        const count = words[index] ?? 0;
        const Mark = count >= task.minWords ? Check : TriangleAlert;
        return (
          <li key={task.number}>
            <Mark aria-hidden="true" strokeWidth={2.6} />
            {taskSubmitWords(task.name, count, task.minWords)}
          </li>
        );
      })}
    </ul>
  );
}

type FootProps = Pick<TabsProps, "tasks" | "words"> & {
  readonly run: RunningTest;
  readonly onSubmit: () => void;
};

function WritingFoot({ tasks, words, run, onSubmit }: FootProps): ReactNode {
  const line = tasks
    .map((task, index) => `${task.name ?? WRITING.yourTask}: ${wordsWord(words[index] ?? 0)}`)
    .join(" · ");
  return (
    <footer className={`${styles["foot"] ?? ""} ${writing["foot"] ?? ""}`}>
      <span className={writing["sum"]}>{line}</span>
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

type DialogsProps = Pick<TabsProps, "tasks" | "words"> & {
  readonly run: RunningTest;
  readonly shown: { readonly open: Open; readonly timeLeft: string };
  readonly show: (open: Open) => void;
};

function WritingDialogs({ tasks, words, run, shown, show }: DialogsProps): ReactNode {
  const router = useRouter();
  const { leaveTo } = useEnding();
  const close = (stillOpen: boolean): void => {
    if (!stillOpen) show("none");
  };
  return (
    <>
      <LeaveDialog
        open={shown.open === "leave"}
        onOpenChange={close}
        onLeave={() => {
          router.push(leaveTo);
        }}
      />
      <SubmitDialog
        open={shown.open === "submit"}
        onOpenChange={close}
        unanswered=""
        summary={<Summary tasks={tasks} words={words} />}
        flagged=""
        timeLeft={shown.timeLeft}
        pending={run.finishing === "submitting"}
        onSubmit={() => {
          void run.finish("submitting");
        }}
      />
    </>
  );
}

type Screen = {
  readonly run: RunningTest;
  readonly dialogs: ReturnType<typeof useDialogs>;
  readonly current: number;
  readonly choose: (index: number) => void;
  /** Each task's words, in the tasks' order. */
  readonly words: readonly number[];
};

/** Everything the Writing screen keeps track of, for one Attempt. */
function useScreen({ attempt, save, submit }: WritingProps): Screen {
  const run = useAttempt(attempt, save, submit, WRITING_TIMING);
  const dialogs = useDialogs(run.clock);
  const [current, choose] = useState(0);
  return {
    run,
    dialogs,
    current,
    choose,
    words: attempt.sheet.tasks.map((task) => countWords(run.state.answers[task.number] ?? "")),
  };
}

function Body({ tasks, screen }: Readonly<{ tasks: readonly SheetTask[]; screen: Screen }>) {
  return (
    <main id="main" className={`${styles["body"] ?? ""} ${writing["body"] ?? ""}`} tabIndex={-1}>
      {tasks.map((task, index) => (
        <WritingTask
          key={task.number}
          task={task}
          shown={index === screen.current}
          tabId={tasks.length > 1 ? tabIdOf(task.number) : null}
          text={screen.run.state.answers[task.number] ?? ""}
          onWrite={screen.run.answer}
        />
      ))}
    </main>
  );
}

export function WritingFrame(props: WritingProps): ReactNode {
  const { attempt } = props;
  const screen = useScreen(props);
  const shared = { tasks: attempt.sheet.tasks, words: screen.words, run: screen.run };
  return (
    <div className={styles["frame"]} data-running-test="" data-m={attempt.module}>
      <Bar
        facts={attempt}
        run={screen.run}
        chooseTheme={props.chooseTheme}
        show={screen.dialogs.show}
        tools={<TaskTabs {...shared} current={screen.current} onChoose={screen.choose} />}
      />
      <Body tasks={shared.tasks} screen={screen} />
      <WritingFoot
        {...shared}
        onSubmit={() => {
          screen.dialogs.show("submit");
        }}
      />
      <WritingDialogs {...shared} shown={screen.dialogs.shown} show={screen.dialogs.show} />
    </div>
  );
}
