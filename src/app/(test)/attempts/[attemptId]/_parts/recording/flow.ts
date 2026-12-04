import type { RecordingState } from "@/modules/attempts";

/**
 * The steps of a Listening test's recording on screen (ticket 25; stories 97 to 104 and 108;
 * prototype: Listening test): the sound check, then "Start the recording" once every part can be
 * played, then playing part by part, then the checking time. A recording that cannot be played
 * before it has ever started is broken: the Attempt is cancelled. A page reopened after the start
 * waits for a press to carry on (a browser plays sound only after one). Pure, so it is tested on
 * its own; the screen and the players follow it.
 */

export type Phase = "check" | "ready" | "resume" | "playing" | "checking" | "broken";

export type Flow = {
  readonly phase: Phase;
  readonly parts: number;
  /** The part playing, or to play next (from 0). */
  readonly part: number;
  /** The place in that part, in seconds. */
  readonly seconds: number;
  readonly duration: number | null;
  /** Which parts can be played. */
  readonly loaded: readonly boolean[];
  /** The sound is held up by the connection. */
  readonly waiting: boolean;
};

export type FlowEvent =
  | { readonly type: "heard" }
  | { readonly type: "loaded"; readonly part: number }
  | { readonly type: "failed"; readonly part: number }
  | { readonly type: "started" }
  | { readonly type: "progress"; readonly seconds: number; readonly duration: number | null }
  | { readonly type: "ended"; readonly part: number }
  /** The browser wants a press before the next part plays. */
  | { readonly type: "blocked" }
  | { readonly type: "waiting"; readonly waiting: boolean };

function phaseFrom(state: RecordingState): Phase {
  if (state.ended) return "checking";
  return state.started ? "resume" : "check";
}

/** The steps as the server last left them. */
export function initialFlow(parts: number, state: RecordingState): Flow {
  return {
    phase: phaseFrom(state),
    parts,
    part: Math.min(state.place?.part ?? 0, Math.max(0, parts - 1)),
    seconds: state.place?.seconds ?? 0,
    duration: null,
    loaded: Array.from({ length: parts }, () => false),
    waiting: false,
  };
}

/** Whether the recording has started (and so can no longer be cancelled). */
export function hasStarted(flow: Flow): boolean {
  return flow.phase === "resume" || flow.phase === "playing" || flow.phase === "checking";
}

/** Every part can be played: "Start the recording" may be pressed. */
export function allLoaded(flow: Flow): boolean {
  return flow.loaded.every(Boolean);
}

function loaded(flow: Flow, part: number): Flow {
  return { ...flow, loaded: flow.loaded.map((done, index) => done || index === part) };
}

function ended(flow: Flow, part: number): Flow {
  if (flow.phase !== "playing" || part !== flow.part) return flow;
  if (part + 1 >= flow.parts) return { ...flow, phase: "checking", waiting: false };
  return { ...flow, part: part + 1, seconds: 0, duration: null, waiting: false };
}

function failed(flow: Flow): Flow {
  if (flow.phase === "check" || flow.phase === "ready") return { ...flow, phase: "broken" };
  return hasStarted(flow) ? { ...flow, waiting: true } : flow;
}

const playing = (flow: Flow): boolean => flow.phase === "playing";

function heard(flow: Flow): Flow {
  return flow.phase === "check" ? { ...flow, phase: "ready" } : flow;
}

function blocked(flow: Flow): Flow {
  return playing(flow) ? { ...flow, phase: "resume", waiting: false } : flow;
}

function started(flow: Flow): Flow {
  return flow.phase === "ready" || flow.phase === "resume" ? { ...flow, phase: "playing" } : flow;
}

function progressed(flow: Flow, seconds: number, duration: number | null): Flow {
  if (!playing(flow)) return flow;
  return { ...flow, duration, seconds: Math.max(flow.seconds, seconds) };
}

/** The next step after something happened. */
export function flowStep(flow: Flow, event: FlowEvent): Flow {
  switch (event.type) {
    case "heard":
      return heard(flow);
    case "loaded":
      return loaded(flow, event.part);
    case "failed":
      return failed(flow);
    case "started":
      return started(flow);
    case "progress":
      return progressed(flow, event.seconds, event.duration);
    case "ended":
      return ended(flow, event.part);
    case "blocked":
      return blocked(flow);
    case "waiting":
      return { ...flow, waiting: playing(flow) ? event.waiting : false };
  }
}
