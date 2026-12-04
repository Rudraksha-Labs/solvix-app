"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";

import type { ActionResult } from "@/lib/entry/server";
import type { SaveAnswersInput } from "@/lib/forms/attempts";
import type { SubmitResult } from "@/modules/attempts";

import type { SaveShown } from "../actions";

import { useEnding } from "./ending";
import {
  attemptSaver,
  type Answers,
  type Saver,
  type SaverState,
  type SaveTiming,
  type SendOutcome,
} from "./saver";

/**
 * A running Attempt in the browser (ticket 19): its answers through the saver, the clock as the
 * server last gave it, and finishing, by Submit or at zero. The server decides; the page shows.
 */

export type SaveAction = (input: SaveAnswersInput) => Promise<ActionResult<SaveShown>>;
export type SubmitAction = (input: {
  readonly attemptId: string;
}) => Promise<ActionResult<SubmitResult>>;

export type AttemptStart = {
  readonly attemptId: string;
  readonly deadline: number;
  readonly now: number;
  readonly answers: Answers;
};

export type Finishing = "no" | "submitting" | "time-up" | "failed";

export function toOutcome(result: ActionResult<SaveShown>): SendOutcome {
  if (!result.ok) return { kind: "failed" };
  const shown = result.data;
  if (shown.ok) return { kind: "saved", deadline: shown.deadline, now: shown.now };
  return shown.reason === "closed" || shown.reason === "not_found"
    ? { kind: "closed" }
    : { kind: "refused" };
}

function browserStorage(): Storage | null {
  return typeof window === "undefined" ? null : window.localStorage;
}

/** Sends what waits when the connection returns, and says when it is lost (story 75). */
function useConnection(saver: Saver): void {
  useEffect(() => {
    const online = (): void => {
      void saver.flush();
    };
    const offline = (): void => {
      saver.wentOffline();
    };
    window.addEventListener("online", online);
    window.addEventListener("offline", offline);
    if (saver.waiting()) void saver.flush();
    return () => {
      window.removeEventListener("online", online);
      window.removeEventListener("offline", offline);
    };
  }, [saver]);
}

/** Every answer saved, then the Attempt submitted; where to go next, or null when it failed. */
async function finishAttempt(saver: Saver, submit: SubmitAction, attemptId: string) {
  await saver.flush();
  try {
    const result = await submit({ attemptId });
    if (!result.ok) return null;
    return result.data.ok ? `/results/${attemptId}` : "/";
  } catch {
    return null;
  }
}

export type Clock = { readonly deadline: number; readonly now: number };

type SaverHooks = {
  readonly onClock: (clock: Clock) => void;
  /** When to save: a Writing answer's own timing (ticket 27); an answer's by default. */
  readonly timing: SaveTiming | undefined;
};

/** The saver of this Attempt, made once, and its state as React sees it. */
function useSaver(start: AttemptStart, save: SaveAction, hooks: SaverHooks) {
  const router = useRouter();
  const [saver] = useState(() =>
    attemptSaver({
      key: `solvix:attempt:${start.attemptId}`,
      initial: start.answers,
      storage: browserStorage(),
      send: async (answers) =>
        toOutcome(await save({ attemptId: start.attemptId, answers: [...answers] })),
      online: () => navigator.onLine,
      onClosed: () => {
        router.replace(`/results/${start.attemptId}`);
      },
      onClock: (deadline, now) => {
        hooks.onClock({ deadline, now });
      },
      ...(hooks.timing === undefined ? {} : { timing: hooks.timing }),
    }),
  );
  const [first] = useState<SaverState>({ answers: start.answers, status: "ready" });
  const state = useSyncExternalStore(saver.subscribe, saver.state, () => first);
  useConnection(saver);
  return { saver, state };
}

export type RunningTest = {
  readonly state: SaverState;
  readonly clock: Clock;
  readonly finishing: Finishing;
  readonly answer: (number: number, value: string) => void;
  readonly finish: (why: "submitting" | "time-up") => Promise<void>;
  /** A new clock from the server outside a save (a Listening recording's start or end). */
  readonly heardClock: (clock: Clock) => void;
};

/** Finishing, by Submit or at zero: every answer saved, then submitted, then on to the list. */
function useFinish(saver: Saver, submit: SubmitAction, attemptId: string) {
  const router = useRouter();
  const { onFinished } = useEnding();
  const [finishing, setFinishing] = useState<Finishing>("no");
  const finish = useCallback(
    async (why: "submitting" | "time-up") => {
      setFinishing(why);
      const next = await finishAttempt(saver, submit, attemptId);
      if (next === null) setFinishing("failed");
      else if (onFinished === undefined) router.replace(next);
      else onFinished();
    },
    [router, saver, attemptId, submit, onFinished],
  );
  return { finishing, finish };
}

export function useAttempt(
  start: AttemptStart,
  save: SaveAction,
  submit: SubmitAction,
  timing?: SaveTiming,
): RunningTest {
  const [clock, setClock] = useState<Clock>({ deadline: start.deadline, now: start.now });
  const saving = useSaver(start, save, { onClock: setClock, timing });
  const ending = useFinish(saving.saver, submit, start.attemptId);
  return {
    state: saving.state,
    clock,
    answer: saving.saver.answer,
    heardClock: setClock,
    ...ending,
  };
}
