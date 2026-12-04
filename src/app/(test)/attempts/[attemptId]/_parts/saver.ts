import { z } from "zod";

import type { SaveStatus } from "@/components/test/saving-sign";
import { ANSWER_MAX, ANSWERS_PER_SAVE, QUESTION_NUMBER_MAX } from "@/lib/forms/attempts";

/**
 * Saving a running test's answers from the browser (stories 74 and 75; spec, Taking a test).
 * Each answer is shown at once, kept in the browser until the server has it, and sent a moment
 * after it is given (at most a few saves a second). A save that fails is tried again; while
 * offline the answers wait on this device and go when the connection returns. Each save tells
 * the clock the server's time. Plain code with no React, so it is tested on its own.
 *
 * Writing (ticket 27; story 116) uses its own timing: a save when typing stops for a moment, and
 * at least every few seconds while it goes on; and a text far longer than an answer.
 */

export type Answers = Readonly<Record<number, string>>;

export type SendOutcome =
  | { readonly kind: "saved"; readonly deadline: number; readonly now: number }
  | { readonly kind: "closed" }
  /** The server would not take these answers (a question the Test does not have): dropped. */
  | { readonly kind: "refused" }
  | { readonly kind: "failed" };

export type SentAnswer = { readonly number: number; readonly value: string };

type KeptStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export type SaverDeps = {
  /** Where this Attempt's unsent answers are kept in the browser. */
  readonly key: string;
  readonly initial: Answers;
  readonly storage: KeptStorage | null;
  readonly send: (answers: readonly SentAnswer[]) => Promise<SendOutcome>;
  readonly online: () => boolean;
  /** The Attempt is over (submitted, or past its time): nothing more can be saved. */
  readonly onClosed: () => void;
  readonly onClock: (deadline: number, now: number) => void;
  /** When to send and how long an answer may be; an answer's own by default. */
  readonly timing?: SaveTiming;
};

export type SaveTiming = {
  /** Send this long after the last change. */
  readonly pauseMs: number;
  /** Never wait longer than this after the first unsent change, even while changes go on. */
  readonly mostWaitMs: number;
  /** The longest answer kept in the browser. */
  readonly longest: number;
};

export type SaverState = { readonly answers: Answers; readonly status: SaveStatus };

export type Saver = {
  readonly state: () => SaverState;
  readonly subscribe: (listener: () => void) => () => void;
  readonly answer: (number: number, value: string) => void;
  /** Send what waits now; true when nothing is left waiting. */
  readonly flush: () => Promise<boolean>;
  readonly wentOffline: () => void;
  readonly waiting: () => boolean;
};

export const SAVE_DELAY_MS = 300;
export const RETRY_MS = 5000;

const ANSWER_TIMING: SaveTiming = {
  pauseMs: SAVE_DELAY_MS,
  mostWaitMs: Number.POSITIVE_INFINITY,
  longest: ANSWER_MAX,
};

/** What the browser kept is outside input: checked before it is used, ignored when wrong. */
const keptSchema = (longest: number) =>
  z.record(z.string().regex(/^\d{1,3}$/), z.string().max(longest));

type Inner = {
  readonly deps: SaverDeps;
  readonly timing: SaveTiming;
  /** When the oldest unsent change was made; null when nothing waits. */
  waitingSince: number | null;
  readonly pending: Map<number, string>;
  readonly listeners: Set<() => void>;
  state: SaverState;
  flying: Promise<boolean> | null;
  timer: ReturnType<typeof setTimeout> | undefined;
};

function readKept(deps: SaverDeps, longest: number): Map<number, string> {
  try {
    const raw = deps.storage?.getItem(deps.key) ?? null;
    const parsed = keptSchema(longest).safeParse(raw === null ? {} : JSON.parse(raw));
    if (!parsed.success) return new Map();
    const entries = Object.entries(parsed.data).map(([n, value]) => [Number(n), value] as const);
    return new Map(entries.filter(([n]) => n >= 1 && n <= QUESTION_NUMBER_MAX));
  } catch {
    return new Map();
  }
}

function keep(inner: Inner): void {
  const { storage, key } = inner.deps;
  try {
    if (inner.pending.size === 0) storage?.removeItem(key);
    else storage?.setItem(key, JSON.stringify(Object.fromEntries(inner.pending)));
  } catch {
    // A browser that refuses storage still saves to the server; nothing is kept here.
  }
}

function change(inner: Inner, next: Partial<SaverState>): void {
  inner.state = { ...inner.state, ...next };
  inner.listeners.forEach((listener) => {
    listener();
  });
}

function withAnswer(answers: Answers, number: number, value: string): Answers {
  const others = Object.entries(answers).filter(([n]) => Number(n) !== number);
  return Object.fromEntries(value === "" ? others : [...others, [number, value]]);
}

function later(inner: Inner, ms: number): void {
  clearTimeout(inner.timer);
  inner.timer = setTimeout(() => {
    void flush(inner);
  }, ms);
}

/** Forget what the server now has, unless it was changed again meanwhile. */
function settle(inner: Inner, sent: readonly SentAnswer[]): void {
  for (const answer of sent)
    if (inner.pending.get(answer.number) === answer.value) inner.pending.delete(answer.number);
  keep(inner);
}

/** Forget answers the server will never take. */
function drop(inner: Inner, sent: readonly SentAnswer[]): void {
  for (const answer of sent) inner.pending.delete(answer.number);
  keep(inner);
}

function afterSend(inner: Inner, sent: readonly SentAnswer[], outcome: SendOutcome): boolean {
  if (outcome.kind === "closed") {
    inner.pending.clear();
    keep(inner);
    inner.deps.onClosed();
    return true;
  }
  if (outcome.kind === "failed") {
    change(inner, { status: inner.deps.online() ? "retrying" : "offline" });
    later(inner, RETRY_MS);
    return false;
  }
  if (outcome.kind === "refused") drop(inner, sent);
  else {
    settle(inner, sent);
    inner.deps.onClock(outcome.deadline, outcome.now);
  }
  if (inner.pending.size > 0) later(inner, inner.timing.pauseMs);
  else change(inner, { status: "saved" });
  return inner.pending.size === 0;
}

/** The next save: after a pause in changes, but never later than the longest wait. */
function soon(inner: Inner): void {
  const now = Date.now();
  inner.waitingSince ??= now;
  const left = inner.waitingSince + inner.timing.mostWaitMs - now;
  later(inner, Math.max(0, Math.min(inner.timing.pauseMs, left)));
}

async function sendOnce(inner: Inner): Promise<boolean> {
  inner.waitingSince = null;
  const sent = [...inner.pending]
    .slice(0, ANSWERS_PER_SAVE)
    .map(([number, value]) => ({ number, value }));
  if (sent.length === 0) return true;
  if (!inner.deps.online()) {
    change(inner, { status: "offline" });
    return false;
  }
  change(inner, { status: "saving" });
  const outcome = await inner.deps.send(sent).catch((): SendOutcome => ({ kind: "failed" }));
  return afterSend(inner, sent, outcome);
}

/** One save at a time: a flush waits for the one in flight, then sends what still waits. */
function flush(inner: Inner): Promise<boolean> {
  clearTimeout(inner.timer);
  const run = (inner.flying ?? Promise.resolve(true)).then(() => sendOnce(inner));
  inner.flying = run;
  void run.finally(() => {
    if (inner.flying === run) inner.flying = null;
  });
  return run;
}

export function attemptSaver(deps: SaverDeps): Saver {
  const timing = deps.timing ?? ANSWER_TIMING;
  const pending = readKept(deps, timing.longest);
  const inner: Inner = {
    deps,
    timing,
    waitingSince: null,
    pending,
    listeners: new Set(),
    state: {
      answers: [...pending].reduce((all, [n, value]) => withAnswer(all, n, value), deps.initial),
      status: "ready",
    },
    flying: null,
    timer: undefined,
  };
  return {
    state: () => inner.state,
    subscribe: (listener) => {
      inner.listeners.add(listener);
      return () => inner.listeners.delete(listener);
    },
    answer: (number, value) => {
      inner.pending.set(number, value);
      keep(inner);
      change(inner, { answers: withAnswer(inner.state.answers, number, value) });
      soon(inner);
    },
    flush: () => flush(inner),
    wentOffline: () => {
      change(inner, { status: "offline" });
    },
    waiting: () => inner.pending.size > 0,
  };
}
