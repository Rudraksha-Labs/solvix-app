import type { PartEvents, PartPlayer } from "./players";

/**
 * A Listening part on YouTube (ADR 0005): YouTube's own embedded player, from the no-cookie
 * address, with its controls, keyboard, related videos and full screen switched off. The page
 * puts a cover over it that takes every click, and the frame is kept out of the tab order. Only
 * the parts of YouTube's IFrame API used here are typed. The API's script is loaded once, the
 * first time a video part is played; the Content Security Policy allows it through the page's own
 * script (`strict-dynamic`) and allows only YouTube's frames.
 */

export const YOUTUBE_API = "https://www.youtube.com/iframe_api";
export const YOUTUBE_HOST = "https://www.youtube-nocookie.com";

/** YouTube's player states, as its API numbers them. */
export const YT_STATE = { unstarted: -1, ended: 0, playing: 1, paused: 2, buffering: 3 } as const;

export type YouTubeVideo = {
  playVideo: () => void;
  pauseVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead: boolean) => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  setVolume: (volume: number) => void;
  getIframe: () => HTMLIFrameElement;
  destroy: () => void;
  /** Takes one of the player's parts away; used for its captions. Not in every player. */
  unloadModule?: (name: string) => void;
};

export type YouTubeOptions = {
  readonly videoId: string;
  readonly host: string;
  readonly width: string;
  readonly height: string;
  readonly playerVars: Readonly<Record<string, number>>;
  readonly events: {
    readonly onReady: () => void;
    readonly onError: () => void;
    readonly onStateChange: (event: { readonly data: number }) => void;
    /** The browser would not let the video start by itself (decision 246). */
    readonly onAutoplayBlocked?: () => void;
  };
};

export type YouTubeApi = {
  readonly Player: new (element: HTMLElement, options: YouTubeOptions) => YouTubeVideo;
};

declare global {
  interface Window {
    YT?: YouTubeApi;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let loading: Promise<YouTubeApi> | null = null;

/** YouTube's IFrame API, loading its script the first time it is needed. */
export function youtubeApi(): Promise<YouTubeApi> {
  const ready = window.YT;
  if (ready !== undefined) return Promise.resolve(ready);
  loading ??= new Promise<YouTubeApi>((resolve, reject) => {
    window.onYouTubeIframeAPIReady = () => {
      if (window.YT === undefined) reject(new Error("YouTube's player did not load."));
      else resolve(window.YT);
    };
    const script = document.createElement("script");
    script.src = YOUTUBE_API;
    script.async = true;
    script.onerror = () => {
      loading = null;
      reject(new Error("YouTube's player did not load."));
    };
    document.head.append(script);
  });
  return loading;
}

/**
 * No controls, no keyboard, no related videos, no full screen, no notes, captions not asked for;
 * inline on a phone.
 */
export const PLAYER_VARS = {
  controls: 0,
  cc_load_policy: 0,
  disablekb: 1,
  rel: 0,
  fs: 0,
  iv_load_policy: 3,
  playsinline: 1,
} as const;

/**
 * YouTube's own start and end (whole seconds) for a part's stretch, so it stops there too. A
 * player shared by several parts has a start only: it is paused at each part's end (decision 246).
 */
export type VideoStretch = { readonly from: number; readonly to?: number };

function varsFor(stretch: VideoStretch | undefined) {
  if (stretch === undefined) return PLAYER_VARS;
  const start = { ...PLAYER_VARS, start: Math.floor(stretch.from) };
  return stretch.to === undefined ? start : { ...start, end: Math.ceil(stretch.to) };
}

type VideoState = {
  readonly videoId: string;
  readonly playerVars: Readonly<Record<string, number>>;
  video: YouTubeVideo | null;
  started: boolean;
  volume: number;
  /** YouTube's last state; `null` before it reported one. */
  last: number | null;
  /** Told when the video is seen to play; `play` waits for it. */
  heard: (() => void) | null;
  /** Told when the browser would not start the video; `play` says so. */
  refused: (() => void) | null;
};

/** How long `play` waits for a video that never begins before it says the browser held it. */
export const BLOCK_WAIT_MS = 4000;
/** How long `play` waits for a video that is loading before it says the browser held it. */
export const HEARD_WAIT_MS = 10_000;

/** How often the place is read to see the video move. */
const MOVE_CHECK_MS = 100;

/** Whether the video has begun: YouTube said "playing" or "loading" since `play`. */
const begun = (state: VideoState): boolean =>
  state.last === YT_STATE.playing || state.last === YT_STATE.buffering;

/**
 * Resolves true when the video is seen to move (owner, 16 December 2026: the timer starts with
 * the sound, not with the press). YouTube says "playing" a moment before the sound comes, so
 * after that word the place is read until it has gone forward. Resolves false when the browser
 * would not start it (decision 246): at once when YouTube says so, after `BLOCK_WAIT_MS` when it
 * never began, after `HEARD_WAIT_MS` when it began loading but never played. A held video is
 * paused, so it cannot start later by itself; the Student's press plays it.
 */
function whenHeard(state: VideoState): Promise<boolean> {
  return new Promise((resolve) => {
    const watch: { timer: number | undefined; first: number | null; waits: number[] } = {
      timer: undefined,
      first: null,
      waits: [],
    };
    const done = (heard: boolean): void => {
      window.clearInterval(watch.timer);
      watch.waits.forEach((wait) => {
        window.clearTimeout(wait);
      });
      state.heard = null;
      state.refused = null;
      if (!heard) hold(state);
      resolve(heard);
    };
    state.heard = () => {
      watch.timer ??= window.setInterval(() => {
        const now = state.video?.getCurrentTime() ?? 0;
        watch.first ??= now;
        if (now > watch.first) done(true);
      }, MOVE_CHECK_MS);
    };
    state.refused = () => {
      done(false);
    };
    watch.waits = [
      window.setTimeout(() => {
        if (!begun(state)) done(false);
      }, BLOCK_WAIT_MS),
      window.setTimeout(() => {
        done(watch.first !== null);
      }, HEARD_WAIT_MS),
    ];
  });
}

/** Stops the video where it is: nothing plays it again until `play` is asked. */
function hold(state: VideoState): void {
  state.started = false;
  state.video?.pauseVideo();
}

/**
 * Captions off (16 December 2026): a Listening Test is heard, not read. YouTube has no setting
 * that keeps them off, so its captions part is taken away, when the video is ready and again each
 * time it starts to play (YouTube loads that part late). Both names it has gone by are tried.
 */
function captionsOff(video: YouTubeVideo | null): void {
  video?.unloadModule?.("captions");
  video?.unloadModule?.("cc");
}

function onState(state: VideoState, events: PartEvents): (event: { data: number }) => void {
  return ({ data }) => {
    state.last = data;
    if (data === YT_STATE.playing) captionsOff(state.video);
    if (data === YT_STATE.playing) state.heard?.();
    if (data === YT_STATE.ended) events.onEnded();
    else if (data === YT_STATE.buffering) events.onWaiting(true);
    else if (data === YT_STATE.playing) events.onWaiting(false);
    else if (data === YT_STATE.paused && state.started) state.video?.playVideo();
  };
}

function create(api: YouTubeApi, place: HTMLElement, state: VideoState, events: PartEvents): void {
  const holder = document.createElement("div");
  place.replaceChildren(holder);
  state.video = new api.Player(holder, {
    videoId: state.videoId,
    host: YOUTUBE_HOST,
    width: "100%",
    height: "100%",
    playerVars: state.playerVars,
    events: {
      onReady: () => {
        state.video?.getIframe().setAttribute("tabindex", "-1");
        state.video?.setVolume(state.volume);
        captionsOff(state.video);
        events.onReady();
      },
      onError: events.onFailed,
      onStateChange: onState(state, events),
      onAutoplayBlocked: () => state.refused?.(),
    },
  });
}

/** Plays from this second; done when the video is seen to play. */
function playFrom(state: VideoState, from: number): Promise<boolean> {
  if (state.video === null) return Promise.resolve(false);
  state.started = true;
  state.last = null;
  const heard = whenHeard(state);
  state.video.seekTo(from, true);
  state.video.playVideo();
  return heard;
}

function stateOf(videoId: string, stretch: VideoStretch | undefined): VideoState {
  return {
    videoId,
    playerVars: varsFor(stretch),
    video: null,
    started: false,
    volume: 100,
    last: null,
    heard: null,
    refused: null,
  };
}

/** A YouTube video drawn into `mount`, played once from the place asked; a stretch if given. */
export function youtubePlayer(
  videoId: string,
  mount: HTMLElement | null,
  events: PartEvents,
  stretch?: VideoStretch,
): PartPlayer {
  const state = stateOf(videoId, stretch);
  if (mount === null) queueMicrotask(events.onFailed);
  else
    youtubeApi().then((api) => {
      create(api, mount, state, events);
    }, events.onFailed);
  return {
    play: (from) => playFrom(state, from),
    position: () => state.video?.getCurrentTime() ?? 0,
    duration: () => {
      const length = state.video?.getDuration() ?? 0;
      return length > 0 ? length : null;
    },
    setVolume: (volume) => {
      state.volume = volume;
      state.video?.setVolume(volume);
    },
    stop: () => {
      hold(state);
    },
    destroy: () => {
      state.video?.destroy();
      state.video = null;
    },
  };
}
