/**
 * A place in a Listening recording, and the place some seconds on (decision 209): the recording
 * never stops once it has started, so leaving the page is not a pause. Used by the server when a
 * page opens again and by the browser when the Student comes back.
 */
/** The checking time after each part, in seconds, for every Listening Test (decision 215). */
export const CHECK_SECONDS = 30;

/**
 * A place: the part, and the seconds since that part started. Past the part's length the
 * seconds are in that part's checking time (decision 215).
 */
export type PlaceInRecording = { readonly part: number; readonly seconds: number };

export type PlaceNow = { readonly place: PlaceInRecording; readonly ended: boolean };

/** The place `extra` seconds after `from`, part after part; `ended` once past the last part. */
export function placeAfter(
  lengths: readonly number[],
  from: PlaceInRecording,
  extra: number,
): PlaceNow {
  const last = Math.max(0, lengths.length - 1);
  let part = Math.min(Math.max(0, from.part), last);
  let seconds = Math.max(0, from.seconds) + Math.max(0, Number.isFinite(extra) ? extra : 0);
  while (part < last && seconds >= (lengths[part] ?? 0)) {
    seconds -= lengths[part] ?? 0;
    part += 1;
  }
  const length = lengths[part] ?? 0;
  return seconds >= length
    ? { place: { part, seconds: length }, ended: true }
    : { place: { part, seconds }, ended: false };
}

/** Each part's time on the clock: its length, then its checking time (decision 215). */
export function slotsOf(lengths: readonly number[]): readonly number[] {
  return lengths.map((length) => length + CHECK_SECONDS);
}

/** Where the recording is on its timetable, `extra` seconds after `from` (decision 215). */
export function timetableAfter(
  lengths: readonly number[],
  from: PlaceInRecording,
  extra: number,
): PlaceNow {
  return placeAfter(slotsOf(lengths), from, extra);
}

/** Whether a place is in its part's checking time: the part itself has ended. */
export function isChecking(lengths: readonly number[], place: PlaceInRecording): boolean {
  return place.seconds >= (lengths[place.part] ?? 0);
}

/** The whole seconds left of the checking time at a place; 0 while its part still plays. */
export function checkLeft(lengths: readonly number[], place: PlaceInRecording): number {
  if (!isChecking(lengths, place)) return 0;
  const end = (lengths[place.part] ?? 0) + CHECK_SECONDS;
  return Math.max(0, Math.ceil(end - place.seconds));
}
