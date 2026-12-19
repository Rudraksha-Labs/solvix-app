import type { ActionResult } from "@/lib/entry/server";
import type { CancelInput, RecordingInput } from "@/lib/forms/attempts";
import type { CancelResult } from "@/modules/attempts";

import type { ClockShown, PlaceShown } from "../../actions";
import type { Clock } from "../use-attempt";
import type { Flow } from "./flow";
import type { MakePlayer } from "./players";

/** What the recording's engine is given and shows (split from `engine.ts` for its length). */

export type RecordingActions = {
  readonly start: (input: { readonly attemptId: string }) => Promise<ActionResult<ClockShown>>;
  readonly report: (input: RecordingInput) => Promise<ActionResult<PlaceShown>>;
  readonly cancel: (input: CancelInput) => Promise<ActionResult<CancelResult>>;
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
  /** The server's timer runs: it starts with the sound, after the press (decision 219). */
  readonly timed: boolean;
};

/** The view a recording starts with. */
export function firstView(flow: Flow, started: boolean): RecordingView {
  return { flow, volume: START_VOLUME, cancel: "no", sampled: false, timed: started };
}

export const TICK_MS = 1000;
export const REPORT_EVERY_TICKS = 5;
/** The volume a Listening test starts at, out of 100 (prototype: 70). */
export const START_VOLUME = 100;
