import {
  CHECK_SECONDS,
  checkLeft,
  isChecking,
  type PlaceInRecording as RecordingPlace,
} from "@/lib/forms/recording-place";
import type { RecordingState } from "@/modules/attempts";

/**
 * The steps of a Listening test's recording on screen (ticket 25; stories 97 to 104 and 108;
 * prototype: Listening test): the sound check, then "Start the recording" once every part can be
 * played, then each part followed by its 30 seconds of checking time (decision 215), the next
 * part starting by itself; a part the browser will not start waits at its start for a press,
 * and the Student misses nothing (decision 246). A recording that cannot be played
 * before it has ever started is broken: the Attempt is cancelled. A page reopened after the start
 * waits for a press to carry on (a browser plays sound only after one). Pure, so it is tested on
 * its own; the screen and the players follow it.
 */

export type Phase = "check" | "ready" | "resume" | "held" | "playing" | "checking" | "broken";

export type Flow = {
  readonly phase: Phase;
  readonly parts: number;
  /** Each part's length in seconds. */
  readonly lengths: readonly number[];
  /** The part playing, to play next, or just ended and in its checking time (from 0). */
  readonly part: number;
  /** The seconds since that part started; past its length they are its checking time. */
  readonly seconds: number;
  readonly duration: number | null;
  /** Which parts can be played. */
  readonly loaded: readonly boolean[];
  /** The sound is held up by the connection. */
  readonly waiting: boolean;
  /** Seconds in a row it has been held up. */
  readonly waited: number;
  /** It was held up for too long: the test stopped and is not counted (decision 224). */
  readonly lost: boolean;
};

/** How many seconds in a row the recording may be held up before the test is stopped (decision 246). */
export const LOST_SECONDS = 30;

export type FlowEvent =
  | { readonly type: "heard" }
  | { readonly type: "loaded"; readonly part: number }
  | { readonly type: "failed"; readonly part: number }
  | { readonly type: "started" }
  | { readonly type: "progress"; readonly seconds: number; readonly duration: number | null }
  | { readonly type: "ended"; readonly part: number }
  /** The browser wants a press before the next part plays. */
  | { readonly type: "blocked" }
  /** The browser would not start a part by itself: it waits at its start for a press (decision 246). */
  | { readonly type: "held" }
  /** A held part waited as long as it may: the recording goes on by the clock (decision 246). */
  | { readonly type: "unheld" }
  /** While the page waited for a press, the recording went on to here, or ended (decision 209). */
  | { readonly type: "moved"; readonly place: RecordingPlace; readonly ended: boolean }
  /** The checking time went on to here by the clock; past it, the next part starts. */
  | { readonly type: "checked"; readonly place: RecordingPlace }
  | { readonly type: "waiting"; readonly waiting: boolean };

function phaseFrom(state: RecordingState): Phase {
  if (state.ended) return "checking";
  return state.started ? "resume" : "check";
}

/** The steps as the server last left them. */
export function initialFlow(lengths: readonly number[], state: RecordingState): Flow {
  const parts = lengths.length;
  return {
    phase: phaseFrom(state),
    parts,
    lengths,
    part: Math.min(state.place?.part ?? 0, Math.max(0, parts - 1)),
    seconds: state.place?.seconds ?? 0,
    duration: null,
    loaded: Array.from({ length: parts }, () => false),
    waiting: false,
    waited: 0,
    lost: false,
  };
}

const STARTED: ReadonlySet<Phase> = new Set(["resume", "held", "playing", "checking"]);

/** Whether the recording has started (and so can no longer be cancelled). */
export function hasStarted(flow: Flow): boolean {
  return STARTED.has(flow.phase);
}

/** Every part can be played: "Start the recording" may be pressed. */
export function allLoaded(flow: Flow): boolean {
  return flow.loaded.every(Boolean);
}

function loaded(flow: Flow, part: number): Flow {
  return { ...flow, loaded: flow.loaded.map((done, index) => done || index === part) };
}

/** The end of a part's checking time, in seconds since the part started. */
const checkEnd = (flow: Flow, part: number): number => (flow.lengths[part] ?? 0) + CHECK_SECONDS;

/** The checking time after the last part: nothing plays after it. */
export function isLastCheck(flow: Flow): boolean {
  return flow.phase === "checking" && flow.part >= flow.parts - 1;
}

/** A part ended: its checking time starts (decision 215). */
function ended(flow: Flow, part: number): Flow {
  if (flow.phase !== "playing" || part !== flow.part) return flow;
  return { ...flow, phase: "checking", seconds: flow.lengths[part] ?? 0, waiting: false };
}

/** The checking time goes on; when the clock is past it, the next part plays. */
function checked(flow: Flow, place: RecordingPlace): Flow {
  if (flow.phase !== "checking") return flow;
  if (place.part === flow.part) return { ...flow, seconds: Math.max(flow.seconds, place.seconds) };
  if (place.part < flow.part) return flow;
  if (isLastCheck(flow)) return { ...flow, seconds: checkEnd(flow, flow.part) };
  return { ...flow, phase: "playing", part: flow.part + 1, seconds: 0, duration: null };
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

/** A part held at its start: nothing is missed, so it waits there (decision 246). */
function held(flow: Flow): Flow {
  return playing(flow) ? { ...flow, phase: "held", seconds: 0, waiting: false, waited: 0 } : flow;
}

function unheld(flow: Flow): Flow {
  return flow.phase === "held" ? { ...flow, phase: "resume" } : flow;
}

const PRESSED: ReadonlySet<Phase> = new Set(["ready", "resume", "held"]);

function started(flow: Flow): Flow {
  return PRESSED.has(flow.phase) ? { ...flow, phase: "playing" } : flow;
}

function moved(flow: Flow, place: RecordingPlace, ended: boolean): Flow {
  if (flow.phase !== "resume") return flow;
  const last = Math.max(0, flow.parts - 1);
  if (ended)
    return {
      ...flow,
      phase: "checking",
      part: last,
      seconds: checkEnd(flow, last),
      waiting: false,
    };
  if (isChecking(flow.lengths, place))
    return { ...flow, ...place, phase: "checking", duration: null, waiting: false };
  return place.part === flow.part
    ? { ...flow, seconds: Math.max(flow.seconds, place.seconds) }
    : { ...flow, ...place, duration: null };
}

function waited(flow: Flow, waiting: boolean): Flow {
  return { ...flow, waiting: playing(flow) ? waiting : false };
}

/** A second of playing: the place moves on; held up for too long, the test stops (decision 224). */
function progressed(flow: Flow, seconds: number, duration: number | null): Flow {
  if (!playing(flow)) return flow;
  const waited = flow.waiting ? flow.waited + 1 : 0;
  if (waited >= LOST_SECONDS) return { ...flow, phase: "broken", waiting: false, lost: true };
  return { ...flow, duration, waited, seconds: Math.max(flow.seconds, seconds) };
}

/** What the top timer shows (decision 247): a part's time left, or its checking time left. */
export type StepTime = {
  readonly kind: "part" | "check";
  readonly part: number;
  readonly seconds: number;
};

/**
 * The time left on the step the Student is on (decision 247): the part playing, held or about to
 * play, or the checking time after it; never the whole test's.
 */
export function stepTime(flow: Flow): StepTime {
  const { part } = flow;
  if (flow.phase === "checking")
    return { kind: "check", part, seconds: checkLeft(flow.lengths, flow) };
  const length = flow.lengths[part] ?? 0;
  return { kind: "part", part, seconds: Math.max(0, Math.ceil(length - flow.seconds)) };
}

/** The next step once the recording has started. */
function playStep(flow: Flow, event: FlowEvent): Flow {
  switch (event.type) {
    case "progress":
      return progressed(flow, event.seconds, event.duration);
    case "ended":
      return ended(flow, event.part);
    case "blocked":
      return blocked(flow);
    case "held":
      return held(flow);
    case "unheld":
      return unheld(flow);
    case "moved":
      return moved(flow, event.place, event.ended);
    case "checked":
      return checked(flow, event.place);
    case "waiting":
      return waited(flow, event.waiting);
    default:
      return flow;
  }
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
    default:
      return playStep(flow, event);
  }
}
