import type { SheetRecording } from "@/modules/attempts";

import { youtubePlayer } from "./youtube";

/**
 * How one part's recording is played (ticket 25; ADR 0005): an uploaded audio file by an audio
 * element with no controls, or a YouTube video by YouTube's own player under a cover. Both are
 * driven the same way, and both play once: nothing here can pause, rewind or skip. If something
 * else pauses the sound (a headset button, the system), it plays on; if something moves it, it
 * goes back to the furthest place heard. A lost connection is waited out, then the sound carries
 * on from where it stopped.
 */

export type PartEvents = {
  /** The recording can be played. */
  readonly onReady: () => void;
  /** The recording cannot be played at all. */
  readonly onFailed: () => void;
  readonly onEnded: () => void;
  /** The sound is held up (a slow or lost connection), or flowing again. */
  readonly onWaiting: (waiting: boolean) => void;
};

export type PartPlayer = {
  /** Plays from this second; false when the browser wants a press first. */
  readonly play: (from: number) => Promise<boolean>;
  readonly position: () => number;
  /** The recording's length in seconds, once known. */
  readonly duration: () => number | null;
  /** From 0 to 100. */
  readonly setVolume: (volume: number) => void;
  readonly destroy: () => void;
};

/** Makes the player of one part; a video is drawn into `mount`. */
export type MakePlayer = (
  recording: SheetRecording,
  mount: HTMLElement | null,
  events: PartEvents,
) => PartPlayer;

/** The parts of an audio element a player uses (a fake one in tests). */
export type AudioLike = Pick<
  HTMLAudioElement,
  | "addEventListener"
  | "removeEventListener"
  | "play"
  | "load"
  | "currentTime"
  | "duration"
  | "volume"
  | "preload"
  | "src"
  | "ended"
>;

const RETRY_MS = 3000;
/** How far the place may move on its own before it is put back (a seek nobody asked for). */
const DRIFT_SECONDS = 2;

/** Whether a move to `to` is one the recording would make by itself from `heard`. */
export function allowedMove(heard: number, to: number): boolean {
  return to >= heard - DRIFT_SECONDS / 2 && to <= heard + DRIFT_SECONDS;
}

type AudioState = { started: boolean; heard: number; retry: number | undefined };

/** Keeps the sound going once started: no pause, no seeking away from the furthest place heard. */
function guard(audio: AudioLike, state: AudioState): Record<string, () => void> {
  return {
    timeupdate: () => {
      if (allowedMove(state.heard, audio.currentTime))
        state.heard = Math.max(state.heard, audio.currentTime);
    },
    seeked: () => {
      if (state.started && !allowedMove(state.heard, audio.currentTime))
        audio.currentTime = state.heard;
    },
    pause: () => {
      if (state.started && !audio.ended) void audio.play().catch(() => undefined);
    },
  };
}

/** After a lost connection: load again, go back to the furthest place heard, play on. */
function recover(audio: AudioLike, state: AudioState, events: PartEvents): void {
  events.onWaiting(true);
  window.clearTimeout(state.retry);
  state.retry = window.setTimeout(() => {
    audio.load();
    audio.currentTime = state.heard;
    audio.play().then(
      () => {
        events.onWaiting(false);
      },
      () => {
        recover(audio, state, events);
      },
    );
  }, RETRY_MS);
}

function listen(audio: AudioLike, state: AudioState, events: PartEvents): () => void {
  const handlers: Record<string, () => void> = {
    ...guard(audio, state),
    loadedmetadata: events.onReady,
    ended: events.onEnded,
    waiting: () => {
      events.onWaiting(true);
    },
    playing: () => {
      events.onWaiting(false);
    },
    error: () => {
      if (state.started) recover(audio, state, events);
      else events.onFailed();
    },
  };
  Object.entries(handlers).forEach(([name, handler]) => {
    audio.addEventListener(name, handler);
  });
  return () => {
    Object.entries(handlers).forEach(([name, handler]) => {
      audio.removeEventListener(name, handler);
    });
  };
}

/** An uploaded audio file, read through its short-lived address; never shown, never controlled. */
export function audioPlayer(
  url: string | null,
  events: PartEvents,
  make: () => AudioLike = () => new Audio(),
): PartPlayer {
  const audio = make();
  const state: AudioState = { started: false, heard: 0, retry: undefined };
  const unlisten = listen(audio, state, events);
  audio.preload = "auto";
  if (url === null) queueMicrotask(events.onFailed);
  else audio.src = url;
  return {
    play: async (from) => {
      state.started = true;
      state.heard = Math.max(state.heard, from);
      audio.currentTime = state.heard;
      return audio.play().then(
        () => true,
        () => false,
      );
    },
    position: () => state.heard,
    duration: () => (Number.isFinite(audio.duration) ? audio.duration : null),
    setVolume: (volume) => {
      audio.volume = Math.min(1, Math.max(0, volume / 100));
    },
    destroy: () => {
      window.clearTimeout(state.retry);
      unlisten();
      audio.src = "";
    },
  };
}

/** Where a part starts and ends in the Test's one recording, in seconds (decision 204). */
export type Stretch = { readonly from: number; readonly to: number };

/** How often the place is looked at to end a part at its `to`. */
const END_CHECK_MS = 250;

type StretchState = { ended: boolean; timer: number | undefined };

/**
 * A part as a stretch of the recording (decision 204): it plays from `from` plus the place asked,
 * tells the place within the part, and ends the part once, at `to`, even when the recording plays
 * on (or at the recording's own end, whichever comes first).
 */
export function stretchPlayer(
  make: (events: PartEvents) => PartPlayer,
  stretch: Stretch,
  events: PartEvents,
): PartPlayer {
  const state: StretchState = { ended: false, timer: undefined };
  const end = (): void => {
    window.clearInterval(state.timer);
    if (state.ended) return;
    state.ended = true;
    events.onEnded();
  };
  const inner = make({ ...events, onEnded: end });
  const length = stretch.to - stretch.from;
  return {
    play: async (place) => {
      const playing = await inner.play(stretch.from + Math.max(0, place));
      state.timer ??= window.setInterval(() => {
        if (inner.position() >= stretch.to) end();
      }, END_CHECK_MS);
      return playing;
    },
    position: () => Math.min(length, Math.max(0, inner.position() - stretch.from)),
    duration: () => length,
    setVolume: inner.setVolume,
    destroy: () => {
      window.clearInterval(state.timer);
      inner.destroy();
    },
  };
}

/** The real players: an audio element for a file, YouTube's player for a video; each a stretch. */
export const makePlayer: MakePlayer = (recording, mount, events) =>
  stretchPlayer(
    (inner) =>
      recording.kind === "audio"
        ? audioPlayer(recording.url, inner)
        : youtubePlayer(recording.videoId, mount, inner, recording),
    recording,
    events,
  );
