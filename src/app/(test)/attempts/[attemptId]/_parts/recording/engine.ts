import type { ActionResult } from "@/lib/entry/server";
import type { RecordingInput } from "@/lib/forms/attempts";
import type { CancelResult, ListeningSheet, RecordingState } from "@/modules/attempts";

import type { ClockShown, PlaceShown } from "../../actions";
import type { Clock } from "../use-attempt";
import { allLoaded, flowStep, initialFlow, type Flow, type FlowEvent } from "./flow";
import type { MakePlayer, PartEvents, PartPlayer } from "./players";

/**
 * The recording of a running Listening test (ticket 25; stories 97 to 104 and 108): it follows
 * the steps in `flow.ts`, drives each part's player, tells the server when the recording starts,
 * where it is every few seconds and when the last part ends, and takes back the clock the server
 * answers. A recording that could not be played before it ever started cancels the Attempt. Plain
 * TypeScript with a subscribe and a snapshot, so React reads it and tests drive it directly.
 */

export type RecordingActions = {
  readonly start: (input: { readonly attemptId: string }) => Promise<ActionResult<ClockShown>>;
  readonly report: (input: RecordingInput) => Promise<ActionResult<PlaceShown>>;
  readonly cancel: (input: { readonly attemptId: string }) => Promise<ActionResult<CancelResult>>;
};

/** How recordings are played: each part, and the sound check's short sample. */
export type Deck = {
  readonly part: MakePlayer;
  readonly sample: (volume: number) => void;
};

/** Where the server's answers go. */
export type Ports = {
  readonly actions: RecordingActions;
  readonly onClock: (clock: Clock) => void;
  /** The Attempt is closed: its time ran out. */
  readonly onClosed: () => void;
};

export type Cancelling = "no" | "cancelling" | "done" | "failed";

export type RecordingView = {
  readonly flow: Flow;
  readonly volume: number;
  readonly cancel: Cancelling;
  /** The sound check's sample has been played. */
  readonly sampled: boolean;
};

export const TICK_MS = 1000;
export const REPORT_EVERY_TICKS = 5;
const RETRY_MS = 3000;
/** The volume a Listening test starts at, out of 100 (prototype: 70). */
export const START_VOLUME = 70;
const MEDIA_KEYS = [
  "pause",
  "seekbackward",
  "seekforward",
  "seekto",
  "previoustrack",
  "nexttrack",
  "stop",
] as const;

type Engine = {
  readonly attemptId: string;
  readonly sheet: ListeningSheet;
  readonly deck: Deck;
  ports: Ports;
  view: RecordingView;
  players: readonly PartPlayer[];
  readonly listeners: Set<() => void>;
  timer: number | undefined;
  ticks: number;
};

function publish(e: Engine, change: Partial<RecordingView>): void {
  e.view = { ...e.view, ...change };
  e.listeners.forEach((listener) => {
    listener();
  });
}

/** The server's answer: its clock, or the Attempt closed. False when it was not heard. */
function heardFrom(e: Engine, result: ActionResult<ClockShown | PlaceShown>): boolean {
  if (!result.ok) return false;
  if (result.data.ok) e.ports.onClock({ deadline: result.data.deadline, now: result.data.now });
  else if (result.data.reason === "closed") e.ports.onClosed();
  return true;
}

function report(e: Engine, place: Omit<RecordingInput, "attemptId">): void {
  const seconds = Number.isFinite(place.seconds) ? Math.max(0, place.seconds) : 0;
  e.ports.actions.report({ attemptId: e.attemptId, ...place, seconds }).then(
    (result) => heardFrom(e, result),
    () => false,
  );
}

/** Tells the server the recording started; tried again until it is heard (story 98). */
function startOnServer(e: Engine): void {
  const again = (): void => {
    window.setTimeout(() => {
      startOnServer(e);
    }, RETRY_MS);
  };
  e.ports.actions.start({ attemptId: e.attemptId }).then((result) => {
    if (!heardFrom(e, result)) again();
  }, again);
}

/** Headset and system media keys do nothing while the recording plays (story 99). */
function lockMediaKeys(): void {
  const session = typeof navigator === "undefined" ? undefined : navigator.mediaSession;
  MEDIA_KEYS.forEach((key) => {
    try {
      session?.setActionHandler(key, () => undefined);
    } catch {
      return;
    }
  });
}

function cancelAttempt(e: Engine): void {
  if (e.view.cancel === "cancelling" || e.view.cancel === "done") return;
  publish(e, { cancel: "cancelling" });
  e.ports.actions.cancel({ attemptId: e.attemptId }).then(
    (result) => {
      const gone = result.ok && (result.data.ok || result.data.reason === "not_found");
      publish(e, { cancel: gone ? "done" : "failed" });
    },
    () => {
      publish(e, { cancel: "failed" });
    },
  );
}

function tick(e: Engine): void {
  const { part } = e.view.flow;
  const player = e.players[part];
  if (player === undefined) return;
  send(e, { type: "progress", seconds: player.position(), duration: player.duration() });
  e.ticks += 1;
  if (e.ticks % REPORT_EVERY_TICKS === 0)
    report(e, { part, seconds: e.view.flow.seconds, ended: false });
}

function phaseChanged(e: Engine): void {
  window.clearInterval(e.timer);
  const { phase } = e.view.flow;
  if (phase === "playing") {
    lockMediaKeys();
    e.timer = window.setInterval(() => {
      tick(e);
    }, TICK_MS);
  }
  if (phase === "broken") cancelAttempt(e);
}

function send(e: Engine, event: FlowEvent): Flow {
  const before = e.view.flow.phase;
  publish(e, { flow: flowStep(e.view.flow, event) });
  if (before !== e.view.flow.phase) phaseChanged(e);
  return e.view.flow;
}

async function playPart(e: Engine, part: number, from: number): Promise<void> {
  const played = await (e.players[part]?.play(from) ?? Promise.resolve(false));
  if (!played) send(e, { type: "blocked" });
}

/** A part ended: the next one plays, or after the last the checking time starts (story 104). */
function partEnded(e: Engine, part: number): void {
  const length = e.players[part]?.duration() ?? e.view.flow.seconds;
  const flow = send(e, { type: "ended", part });
  if (flow.phase === "checking") report(e, { part, seconds: length, ended: true });
  else if (flow.phase === "playing" && flow.part === part + 1) {
    report(e, { part: part + 1, seconds: 0, ended: false });
    void playPart(e, part + 1, 0);
  }
}

function eventsOf(e: Engine, part: number): PartEvents {
  return {
    onReady: () => send(e, { type: "loaded", part }),
    onFailed: () => send(e, { type: "failed", part }),
    onEnded: () => {
      partEnded(e, part);
    },
    onWaiting: (waiting) => send(e, { type: "waiting", waiting }),
  };
}

/** The players are made once the page has drawn the places for its videos. */
function attach(e: Engine, mounts: readonly (HTMLElement | null)[]): () => void {
  const flow = e.view.flow;
  publish(e, { flow: { ...flow, loaded: flow.loaded.map(() => false) } });
  e.players = e.sheet.parts.map((part, index) =>
    e.deck.part(part.recording, mounts[index] ?? null, eventsOf(e, index)),
  );
  e.players.forEach((player) => {
    player.setVolume(e.view.volume);
  });
  return () => {
    window.clearInterval(e.timer);
    e.players.forEach((player) => {
      player.destroy();
    });
    e.players = [];
  };
}

/** "Start the recording", or carry on after a reload: the sound starts inside the press. */
async function start(e: Engine): Promise<void> {
  const { phase, part, seconds } = e.view.flow;
  if (phase === "resume") {
    const played = await (e.players[part]?.play(seconds) ?? Promise.resolve(false));
    if (played) send(e, { type: "started" });
    return;
  }
  if (phase !== "ready" || !allLoaded(e.view.flow)) return;
  const played = e.players[0]?.play(0) ?? Promise.resolve(false);
  startOnServer(e);
  send(e, { type: "started" });
  if (!(await played)) send(e, { type: "blocked" });
}

export type RecordingEngine = {
  readonly subscribe: (listener: () => void) => () => void;
  readonly view: () => RecordingView;
  readonly setPorts: (ports: Ports) => void;
  readonly attach: (mounts: readonly (HTMLElement | null)[]) => () => void;
  readonly playSample: () => void;
  readonly heard: () => void;
  readonly start: () => Promise<void>;
  readonly setVolume: (volume: number) => void;
  readonly retryCancel: () => void;
};

type Setup = {
  readonly attemptId: string;
  readonly sheet: ListeningSheet;
  readonly initial: RecordingState;
  readonly deck: Deck;
  readonly ports: Ports;
};

function engineOf(setup: Setup): Engine {
  const flow = initialFlow(setup.sheet.parts.length, setup.initial);
  return {
    ...setup,
    view: { flow, volume: START_VOLUME, cancel: "no", sampled: false },
    players: [],
    listeners: new Set(),
    timer: undefined,
    ticks: 0,
  };
}

export function recordingEngine(setup: Setup): RecordingEngine {
  const e = engineOf(setup);
  return {
    subscribe: (listener) => {
      e.listeners.add(listener);
      return () => e.listeners.delete(listener);
    },
    view: () => e.view,
    setPorts: (ports) => {
      e.ports = ports;
    },
    attach: (mounts) => attach(e, mounts),
    playSample: () => {
      e.deck.sample(e.view.volume);
      publish(e, { sampled: true });
    },
    heard: () => send(e, { type: "heard" }),
    start: () => start(e),
    setVolume: (volume) => {
      e.players.forEach((player) => {
        player.setVolume(volume);
      });
      publish(e, { volume });
    },
    retryCancel: () => {
      cancelAttempt(e);
    },
  };
}
