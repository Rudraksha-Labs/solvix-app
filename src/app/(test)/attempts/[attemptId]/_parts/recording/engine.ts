import type { ListeningSheet, RecordingState } from "@/modules/attempts";

import { anchored, catchUp, lockMediaKeys, placeNow } from "./clock";
import {
  holdOnServer,
  lengthsOf,
  publish,
  releaseOnServer,
  report,
  startOnServer,
  type Engine,
} from "./engine-server";
import {
  HOLD_MS,
  REPORT_EVERY_TICKS,
  firstView,
  TICK_MS,
  type Deck,
  type Ports,
  type RecordingView,
} from "./engine-types";
import { allLoaded, flowStep, initialFlow, type Flow, type FlowEvent } from "./flow";
import type { PartEvents } from "./players";

/**
 * The recording of a running Listening test (ticket 25): it follows the steps in `flow.ts`,
 * drives each part's player, tells the server the start, the place and each part's end, counts
 * the checking times (decision 215) and cancels an Attempt whose recording cannot be played or
 * is held up for too long (decision 224). Plain TypeScript with a subscribe and a snapshot.
 */

export {
  HOLD_MS,
  REPORT_EVERY_TICKS,
  START_VOLUME,
  TICK_MS,
  type Cancelling,
  type Deck,
  type Ports,
  type RecordingActions,
  type RecordingView,
} from "./engine-types";

function cancelAttempt(e: Engine): void {
  if (e.view.cancel === "cancelling" || e.view.cancel === "done") return;
  publish(e, { cancel: "cancelling" });
  e.players.forEach((player) => {
    player.destroy();
  });
  e.ports.actions.cancel({ attemptId: e.attemptId, lost: e.view.flow.lost }).then(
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
  if (phase === "held") heldNow(e);
  if (phase === "broken") cancelAttempt(e);
  // Waiting for a press: the recording goes on by the clock, not from the press.
  if (phase === "resume")
    e.anchor = anchored({ part: e.view.flow.part, seconds: e.view.flow.seconds });
}

/**
 * A part waits at its start (decision 246): its clock stands still and the server is told; after
 * `HOLD_MS` the recording goes on by the clock, as when the Student leaves (decision 209).
 */
function heldNow(e: Engine): void {
  const { part } = e.view.flow;
  e.heldAt = Date.now();
  e.anchor = anchored({ part, seconds: 0 });
  // Before the first sound no timer runs: the wait is as before the press, with no end.
  if (!e.view.timed) return;
  holdOnServer(e, part);
  e.timer = window.setInterval(() => {
    if (Date.now() - e.heldAt >= HOLD_MS) send(e, { type: "unheld" });
  }, TICK_MS);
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
  if (!played) send(e, { type: "held" });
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
  e.players = e.deck.parts(
    e.sheet.parts.map((part, index) => ({
      recording: part.recording,
      mount: mounts[index] ?? null,
      events: eventsOf(e, index),
    })),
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
  releaseOnServer(e);
  const played = await (e.players[part]?.play(seconds) ?? Promise.resolve(false));
  if (played) send(e, { type: "started" });
}

/** The press on a held part (decision 246): it plays from its start, and nothing is lost. */
async function playHeld(e: Engine): Promise<void> {
  const { part } = e.view.flow;
  const played = await (e.players[part]?.play(0) ?? Promise.resolve(false));
  if (!played || e.view.flow.phase !== "held") return;
  e.anchor = anchored({ part, seconds: 0 });
  if (e.view.timed) releaseOnServer(e);
  else timeFromNow(e);
  send(e, { type: "started" });
}

/** The sound is heard for the first time: the server's timer starts now (decision 223). */
function timeFromNow(e: Engine): void {
  e.anchor = anchored({ part: 0, seconds: 0 });
  startOnServer(e);
  publish(e, { timed: true });
}

/** The press shows the questions; the timer starts once the sound plays (decision 219). */
async function start(e: Engine): Promise<void> {
  const { phase } = e.view.flow;
  if (phase === "resume") return carryOn(e);
  if (phase === "held") return playHeld(e);
  if (phase !== "ready" || !allLoaded(e.view.flow)) return;
  const sound = e.players[0]?.play(0) ?? Promise.resolve(false);
  send(e, { type: "started" });
  const played = await sound;
  if (e.view.flow.phase === "broken") return;
  if (played) timeFromNow(e);
  else send(e, { type: "held" });
}

export type RecordingEngine = {
  readonly subscribe: (listener: () => void) => () => void;
  readonly view: () => RecordingView;
  readonly setPorts: (ports: Ports) => void;
  readonly attach: (mounts: readonly (HTMLElement | null)[]) => () => void;
  readonly playSample: () => void;
  readonly heard: () => void;
  readonly start: () => Promise<void>;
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
    view: firstView(flow, setup.initial.started),
    players: [],
    listeners: new Set(),
    timer: undefined,
    ticks: 0,
    anchor: anchored({ part: flow.part, seconds: flow.seconds }),
    heldAt: 0,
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
    retryCancel: () => {
      cancelAttempt(e);
    },
  };
}
