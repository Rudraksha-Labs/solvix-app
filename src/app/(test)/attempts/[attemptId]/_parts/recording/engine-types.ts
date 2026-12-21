import type { ActionResult } from "@/lib/entry/server";
import type { CancelInput, RecordingInput } from "@/lib/forms/attempts";
import type { CancelResult } from "@/modules/attempts";

import type { ClockShown, HoldShown, PlaceShown } from "../../actions";
import type { Clock } from "../use-attempt";
import type { Flow } from "./flow";
import type { MakePlayers } from "./players";

/** What the recording's engine is given and shows (split from `engine.ts` for its length). */

export type RecordingActions = {
  readonly start: (input: { readonly attemptId: string }) => Promise<ActionResult<ClockShown>>;
  readonly report: (input: RecordingInput) => Promise<ActionResult<PlaceShown>>;
  readonly cancel: (input: CancelInput) => Promise<ActionResult<CancelResult>>;
  /** A part waits at its start for a press: the server's clock waits too (decision 246). */
  readonly hold: (input: {
    readonly attemptId: string;
    readonly part: number;
  }) => Promise<ActionResult<HoldShown>>;
  /** The press after a wait: the server's clock goes on. */
  readonly release: (input: { readonly attemptId: string }) => Promise<ActionResult<HoldShown>>;
};

/** How recordings are played: every part's player, and the sound check's short sample. */
export type Deck = {
  readonly parts: MakePlayers;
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
  /** The server's timer runs: it starts with the sound, after the press (decision 219). */
  readonly timed: boolean;
};

/** The view a recording starts with. */
export function firstView(flow: Flow, started: boolean): RecordingView {
  return { flow, volume: START_VOLUME, cancel: "no", sampled: false, timed: started };
}

export const TICK_MS = 1000;
/** The longest a held part waits at its start before the recording goes on (decision 246). */
export const HOLD_MS = 60_000;
export const REPORT_EVERY_TICKS = 5;
/** The volume a Listening test starts at, out of 100 (prototype: 70). */
export const START_VOLUME = 100;
