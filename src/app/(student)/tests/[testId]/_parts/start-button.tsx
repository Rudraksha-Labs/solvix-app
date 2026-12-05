"use client";

import { ArrowRight } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";

import { Dialog } from "@/components/dialog/dialog";
import { Button } from "@/components/form/button";
import type { ActionResult } from "@/lib/entry/server";
import type { TestKind, TestModule } from "@/lib/test-format";

import type { StartShown } from "../actions";
import styles from "./start.module.css";
import { askWords, START, startButtonWords } from "./words";

/**
 * Starting a test (ticket 19; story 71; decision 127): the big button opens one confirmation,
 * "Start the test now?", with the timer's length, that it cannot be paused and the allowance it
 * uses. "Not yet" or Escape closes it and nothing is recorded; only "Start the test" starts the
 * Attempt, on the server, which then opens.
 */

export type StartAction = (input: { readonly testId: string }) => Promise<ActionResult<StartShown>>;

type StartButtonProps = {
  readonly testId: string;
  readonly minutes: number;
  readonly kind: TestKind;
  /** The Module, for the confirmation's words: a Listening timer waits for its recording. */
  readonly module?: TestModule;
  readonly left: number;
  readonly start: StartAction;
  /** A retake (ticket 35): the button reads "Take it again". */
  readonly again?: boolean;
};

/** Where a start leads: the new Attempt, the one in progress, or nowhere (refused). */
function nextAddress(result: ActionResult<StartShown>): string | null {
  if (!result.ok) return null;
  const shown = result.data;
  if (shown.ok) return `/attempts/${shown.attemptId}`;
  return shown.reason === "in_progress" ? `/attempts/${shown.attemptId}` : null;
}

type Started = {
  readonly state: "asking" | "closed" | "starting" | "failed";
  readonly setState: (state: Started["state"]) => void;
  readonly begin: () => Promise<void>;
};

function useStart(props: StartButtonProps): Started {
  const router = useRouter();
  const [state, setState] = useState<Started["state"]>("closed");
  const begin = async (): Promise<void> => {
    setState("starting");
    const next = await props.start({ testId: props.testId }).then(nextAddress, () => null);
    if (next !== null) {
      router.push(next);
      return;
    }
    setState("failed");
    router.refresh();
  };
  return { state, setState, begin };
}

type AskProps = StartButtonProps & {
  readonly state: Started["state"];
  readonly close: () => void;
  readonly begin: () => void;
};

function Ask({ state, close, begin, ...props }: Readonly<AskProps>): ReactNode {
  const starting = state === "starting";
  return (
    <Dialog
      open={state === "asking" || starting}
      onOpenChange={(open) => {
        if (!open && !starting) close();
      }}
      title={START.ask}
      student
      footer={
        <>
          <Button variant="ghost" onClick={close}>
            {START.notYet}
          </Button>
          <Button disabled={starting} onClick={begin}>
            {starting ? START.starting : START.start}
          </Button>
        </>
      }
    >
      <p>{askWords(props.minutes, props.kind, props.left, props.module)}</p>
    </Dialog>
  );
}

export function StartButton(props: Readonly<StartButtonProps>): ReactNode {
  const { state, setState, begin } = useStart(props);
  return (
    <>
      <Button
        wide
        className={styles["startButton"]}
        onClick={() => {
          setState("asking");
        }}
      >
        {props.again === true ? START.again : startButtonWords(props.minutes)}
        <ArrowRight aria-hidden="true" strokeWidth={2.4} />
      </Button>
      {state === "failed" ? (
        <p className={styles["failed"]} role="alert">
          {START.failed}
        </p>
      ) : null}
      <Ask
        {...props}
        state={state}
        close={() => {
          setState("closed");
        }}
        begin={() => void begin()}
      />
    </>
  );
}
