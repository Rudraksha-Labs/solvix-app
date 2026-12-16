import type { ActionResult } from "@/lib/entry/server";
import type { RecordingInput } from "@/lib/forms/attempts";
import type { ListeningSheet, RecordingState } from "@/modules/attempts";

import type { ClockShown, PlaceShown } from "../../actions";
import { anchored, catchUp, lockMediaKeys, placeNow, type Anchor } from "./clock";
import {
  REPORT_EVERY_TICKS,
  START_VOLUME,
  TICK_MS,
  type Deck,
  type Ports,
  type RecordingView,
} from "./engine-types";
import { allLoaded, flowStep, initialFlow, type Flow, type FlowEvent } from "./flow";
import type { PartEvents, PartPlayer } from "./players";

/**
 * The recording of a running Listening test (ticket 25; stories 97 to 104 and 108): it follows
 * the steps in `flow.ts`, drives each part's player, tells the server when the recording starts,
 * where it is every few seconds and when each part ends, counts each part's checking time and
 * starts the next part by itself (decision 215), and takes back the clock the server answers. A
 * recording that could not be played before it ever started cancels the Attempt. Plain
 * TypeScript with a subscribe and a snapshot, so React reads it and tests drive it directly.
 */

const RETRY_MS = 3000;

export {
  REPORT_EVERY_TICKS,
  START_VOLUME,
  TICK_MS,
  type Cancelling,
  type Deck,
  type Ports,
  type RecordingActions,
  type RecordingView,
} from "./engine-types";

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
  /** A place the recording was at, and when: its place now is this plus the time since. */
  anchor: Anchor;
  starting: boolean;
};

const lengthsOf = (e: Pick<Engine, "sheet">): readonly number[] =>
  e.sheet.parts.map((part) => part.recording.to - part.recording.from);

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
  if (phase === "checking")
    e.timer = window.setInterval(() => {
      checkTick(e);
    }, TICK_MS);
  if (phase === "broken") cancelAttempt(e);
  // Waiting for a press: the recording goes on by the clock, not from the press.
  if (phase === "resume")
    e.anchor = anchored({ part: e.view.flow.part, seconds: e.view.flow.seconds });
}

function send(e: Engine, event: FlowEvent): Flow {
  const before = e.view.flow.phase;
  publish(e, { flow: flowStep(e.view.flow, event) });
  if (before !== e.view.flow.phase) phaseChanged(e);
  return e.view.flow;
}

async function playPart(e: Engine, part: number, from: number): Promise<void> {
  e.anchor = anchored({ part, seconds: from });
  const played = await (e.players[part]?.play(from) ?? Promise.resolve(false));
  if (!played) send(e, { type: "blocked" });
}

/**
 * A part ended: its 30 seconds of checking time start now (decision 215), counted from the end
 * the Student heard, so a held-up part never shortens them.
 */
function partEnded(e: Engine, part: number): void {
  const before = e.view.flow;
  if (before.phase !== "playing" || before.part !== part) return;
  const seconds = before.lengths[part] ?? before.seconds;
  e.anchor = anchored({ part, seconds });
  send(e, { type: "ended", part });
  report(e, { part, seconds, ended: part >= before.parts - 1 });
}

/** A second of checking time: when the clock is past it, the next part plays by itself. */
function checkTick(e: Engine): void {
  const now = placeNow(lengthsOf(e), e.anchor);
  const flow = send(e, { type: "checked", place: now.place });
  if (flow.phase === "playing") {
    report(e, { part: flow.part, seconds: 0, ended: false });
    void playPart(e, flow.part, 0);
  } else if (now.ended) window.clearInterval(e.timer);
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
  const shown = (): void => {
    catchUp(e.view.flow, e.players, { lengths: lengthsOf(e), anchor: e.anchor });
  };
  document.addEventListener("visibilitychange", shown);
  return () => {
    document.removeEventListener("visibilitychange", shown);
    window.clearInterval(e.timer);
    e.players.forEach((player) => {
      player.destroy();
    });
    e.players = [];
  };
}

/**
 * Carry on after a reload or a blocked part (decision 209): from where the recording is now by
 * the clock, the wait before the press counted too; straight to the checking time when the
 * recording has ended meanwhile.
 */
async function carryOn(e: Engine): Promise<void> {
  const now = placeNow(lengthsOf(e), e.anchor);
  const { part, seconds, phase } = send(e, { type: "moved", ...now });
  e.anchor = anchored({ part, seconds });
  if (phase === "checking") {
    report(e, { part, seconds, ended: part >= e.sheet.parts.length - 1 });
    return;
  }
  const played = await (e.players[part]?.play(seconds) ?? Promise.resolve(false));
  if (played) send(e, { type: "started" });
}

/** "Start the recording" or carry on: the timer starts once the sound plays (16 December 2026). */
async function start(e: Engine): Promise<void> {
  const { phase } = e.view.flow;
  if (phase === "resume") return carryOn(e);
  if (phase !== "ready" || !allLoaded(e.view.flow) || e.starting) return;
  e.starting = true;
  const played = await (e.players[0]?.play(0) ?? Promise.resolve(false));
  e.starting = false;
  if (!played) return;
  e.anchor = anchored({ part: 0, seconds: 0 });
  startOnServer(e);
  send(e, { type: "started" });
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
  const flow = initialFlow(lengthsOf(setup), setup.initial);
  return {
    ...setup,
    view: { flow, volume: START_VOLUME, cancel: "no", sampled: false },
    players: [],
    listeners: new Set(),
    timer: undefined,
    ticks: 0,
    anchor: anchored({ part: flow.part, seconds: flow.seconds }),
    starting: false,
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
