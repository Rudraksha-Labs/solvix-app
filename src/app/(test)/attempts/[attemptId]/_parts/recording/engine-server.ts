import type { ActionResult } from "@/lib/entry/server";
import type { RecordingInput } from "@/lib/forms/attempts";
import type { ListeningSheet } from "@/modules/attempts";

import type { ClockShown, HoldShown, PlaceShown } from "../../actions";
import type { Anchor } from "./clock";
import type { Deck, Ports, RecordingView } from "./engine-types";
import type { PartPlayer } from "./players";

/**
 * The recording engine's state, and what it tells the server (split from `engine.ts` for its
 * length): the start, the place every few seconds, and a part held at its start and let go
 * (decision 246). Each answer brings back the server's clock.
 */

const RETRY_MS = 3000;

export type Engine = {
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
  /** When the part now held at its start began to wait (decision 246). */
  heldAt: number;
};

export const lengthsOf = (e: Pick<Engine, "sheet">): readonly number[] =>
  e.sheet.parts.map((part) => part.recording.to - part.recording.from);

export function publish(e: Engine, change: Partial<RecordingView>): void {
  e.view = { ...e.view, ...change };
  e.listeners.forEach((listener) => {
    listener();
  });
}

/** The server's answer: its clock, or the Attempt closed. False when it was not heard. */
function heardFrom(e: Engine, result: ActionResult<ClockShown | PlaceShown | HoldShown>): boolean {
  if (!result.ok) return false;
  if (result.data.ok) e.ports.onClock({ deadline: result.data.deadline, now: result.data.now });
  else if (result.data.reason === "closed") e.ports.onClosed();
  return true;
}

export function report(e: Engine, place: Omit<RecordingInput, "attemptId">): void {
  const seconds = Number.isFinite(place.seconds) ? Math.max(0, place.seconds) : 0;
  e.ports.actions.report({ attemptId: e.attemptId, ...place, seconds }).then(
    (result) => heardFrom(e, result),
    () => false,
  );
}

type Ask = () => Promise<ActionResult<ClockShown | HoldShown>>;

/** Asks the server, and again until it is heard; its clock is taken back. */
function untilHeard(e: Engine, ask: Ask): void {
  const again = (): void => {
    window.setTimeout(() => {
      untilHeard(e, ask);
    }, RETRY_MS);
  };
  ask().then((result) => {
    if (!heardFrom(e, result)) again();
  }, again);
}

/** Tells the server the recording started; tried again until it is heard (story 98). */
export function startOnServer(e: Engine): void {
  untilHeard(e, () => e.ports.actions.start({ attemptId: e.attemptId }));
}

/** Tells the server a part waits at its start, so its clock waits too (decision 246). */
export function holdOnServer(e: Engine, part: number): void {
  e.ports.actions.hold({ attemptId: e.attemptId, part }).then(
    (result) => heardFrom(e, result),
    () => false,
  );
}

/** Tells the server the wait is over, so its clock goes on (decision 246). */
export function releaseOnServer(e: Engine): void {
  untilHeard(e, () => e.ports.actions.release({ attemptId: e.attemptId }));
}
