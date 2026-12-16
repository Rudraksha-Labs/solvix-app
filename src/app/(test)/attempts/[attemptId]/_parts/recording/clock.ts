import { timetableAfter, type PlaceInRecording, type PlaceNow } from "@/lib/forms/recording-place";

/**
 * The recording's clock in the browser (decision 209): the recording never stops once it has
 * started, so its place now is a place it was at plus the time since. Leaving the page, waiting
 * before a press, or a phone holding the sound of a hidden tab is never a pause. The clock runs
 * over the timetable: each part, then its 30 seconds of checking time (decision 215).
 */

/** A place the recording was at, and when. */
export type Anchor = { readonly place: PlaceInRecording; readonly at: number };

export const anchored = (place: PlaceInRecording): Anchor => ({ place, at: Date.now() });

/** Where the recording is now by the clock, on its timetable. */
export function placeNow(lengths: readonly number[], anchor: Anchor): PlaceNow {
  return timetableAfter(lengths, anchor.place, (Date.now() - anchor.at) / 1000);
}

/** How far behind the clock the sound may be, in seconds, before it is moved on. */
const BEHIND_SECONDS = 5;

type Playing = { readonly phase: string; readonly part: number };
type Seekable = {
  readonly position: () => number;
  readonly play: (from: number) => Promise<boolean>;
};

/**
 * The tab is shown again while the recording plays: a phone may have held the sound while the
 * tab was hidden. Sound too far behind the clock moves on to the clock's place; past the part's
 * end it moves to the end, so the part ends and the next one plays as usual.
 */
export function catchUp(
  flow: Playing,
  players: readonly Seekable[],
  clock: { readonly lengths: readonly number[]; readonly anchor: Anchor },
): void {
  const player = players[flow.part];
  if (flow.phase !== "playing" || player === undefined) return;
  if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
  const now = placeNow(clock.lengths, clock.anchor);
  const end = clock.lengths[flow.part] ?? 0;
  const due = now.place.part > flow.part ? end : Math.min(end, now.place.seconds);
  if (due - player.position() > BEHIND_SECONDS) void player.play(due);
}

const MEDIA_KEYS = [
  "pause",
  "seekbackward",
  "seekforward",
  "seekto",
  "previoustrack",
  "nexttrack",
  "stop",
] as const;

/** Headset and system media keys do nothing while the recording plays (story 99). */
export function lockMediaKeys(): void {
  const session = typeof navigator === "undefined" ? undefined : navigator.mediaSession;
  MEDIA_KEYS.forEach((key) => {
    try {
      session?.setActionHandler(key, () => undefined);
    } catch {
      return;
    }
  });
}
