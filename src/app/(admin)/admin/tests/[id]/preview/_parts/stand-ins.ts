import type { RecordingActions } from "@/app/(test)/attempts/[attemptId]/_parts/recording/engine";
import type {
  SaveAction,
  SubmitAction,
} from "@/app/(test)/attempts/[attemptId]/_parts/use-attempt";
import type { FormState } from "@/lib/entry/server";
import type { RecordingInput, SaveAnswersInput } from "@/lib/forms/attempts";

import type { PreviewOutcome } from "../actions";

/**
 * The server's part in a running test, played in the browser for an Admin's preview (ticket 29,
 * story 225): answers are kept in memory, the clock is this browser's (the Test's length from the
 * start, a Listening recording's checking time after its last part), and Submit sends the answers
 * once to be marked. No Attempt is made, nothing is saved, no allowance is used.
 */

export type PreviewModule = "reading" | "listening" | "writing";

/** What the preview action answers: the outcome, or "not found" for anyone but an Admin. */
export type PreviewAnswer = PreviewOutcome | { readonly problem: "not-found" };

export type PreviewAction = (
  previous: FormState<PreviewAnswer>,
  data: FormData,
) => Promise<FormState<PreviewAnswer>>;

export type PreviewSetup = {
  readonly testId: string;
  readonly module: PreviewModule;
  readonly minutes: number;
  /** Listening only: the checking time after each part, the parts, and the whole length. */
  readonly listening: {
    readonly checkSeconds: number;
    readonly parts: number;
    readonly seconds: number;
  } | null;
  readonly send: PreviewAction;
  readonly now: () => number;
};

export type StandIns = {
  readonly save: SaveAction;
  readonly submit: SubmitAction;
  readonly recordingActions: RecordingActions;
  /** The clock as the preview starts. */
  readonly clock: { readonly deadline: number; readonly now: number };
  /** What Submit was answered; null before it. */
  readonly answered: () => PreviewAnswer | null;
};

type Running = {
  readonly setup: PreviewSetup;
  readonly answers: Map<number, string>;
  readonly startedAt: number;
  deadline: number;
  answered: PreviewAnswer | null;
};

function keep(run: Running, input: SaveAnswersInput): void {
  for (const { number, value } of input.answers) {
    if (value === "") run.answers.delete(number);
    else run.answers.set(number, value);
  }
}

function formOf(run: Running): FormData {
  const data = new FormData();
  const answers = [...run.answers].map(([number, value]) => ({ number, value }));
  const seconds = Math.max(0, Math.round((run.setup.now() - run.startedAt) / 1000));
  data.set("testId", run.setup.testId);
  data.set("answers", JSON.stringify({ module: run.setup.module, answers }));
  data.set("seconds", String(seconds));
  return data;
}

const SENT = { ok: true, data: { ok: true, attemptId: "preview" } } as const;

async function submitOnce(run: Running): ReturnType<SubmitAction> {
  const answer = await run.setup.send(null, formOf(run));
  if (answer === null) return { ok: false, error: { code: "server_error", message: "" } };
  if (!answer.ok) return answer;
  run.answered = answer.data;
  return SENT;
}

/** A Listening report: the place heard, and the checking time once the last part ends. */
function heard(run: Running, input: RecordingInput) {
  const now = run.setup.now();
  const last = run.setup.listening === null ? 0 : run.setup.listening.parts - 1;
  const checking = (run.setup.listening?.checkSeconds ?? 0) * 1000;
  if (input.ended && input.part === last) run.deadline = Math.min(run.deadline, now + checking);
  const place = { part: input.part, seconds: input.seconds };
  return { ok: true, data: { ok: true, place, deadline: run.deadline, now } } as const;
}

function clockOf(run: Running) {
  return { ok: true, data: { ok: true, deadline: run.deadline, now: run.setup.now() } } as const;
}

function recordingOf(run: Running): RecordingActions {
  return {
    start: () => {
      const now = run.setup.now();
      run.deadline = now + (run.setup.listening?.seconds ?? run.setup.minutes * 60) * 1000;
      return Promise.resolve({ ok: true, data: { ok: true, deadline: run.deadline, now } });
    },
    report: (input) => Promise.resolve(heard(run, input)),
    cancel: () => Promise.resolve({ ok: true, data: { ok: true } }),
    // A held part (decision 246): the preview's clock simply goes on.
    hold: () => Promise.resolve(clockOf(run)),
    release: () => Promise.resolve(clockOf(run)),
  };
}

export function previewStandIns(setup: PreviewSetup): StandIns {
  const startedAt = setup.now();
  const run: Running = {
    ...{ setup, answers: new Map(), startedAt },
    ...{ deadline: startedAt + setup.minutes * 60_000, answered: null },
  };
  return {
    save: (input) => {
      keep(run, input);
      const shown = { ok: true, deadline: run.deadline, now: setup.now() } as const;
      return Promise.resolve({ ok: true, data: shown });
    },
    submit: () => submitOnce(run),
    recordingActions: recordingOf(run),
    clock: { deadline: run.deadline, now: startedAt },
    answered: () => run.answered,
  };
}
