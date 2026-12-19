// @vitest-environment jsdom
import {
  allowedMove,
  audioPlayer,
  stretchPlayer,
  type AudioLike,
  type PartEvents,
} from "./players";
import { PLAYER_VARS, YOUTUBE_API, YOUTUBE_HOST, YT_STATE, youtubePlayer } from "./youtube";
import type { YouTubeApi, YouTubeOptions, YouTubeVideo } from "./youtube";

// Ticket 25 (stories 99, 102 and 103; ADR 0005): each part's recording plays once. Nothing can
// pause, rewind or skip it; a lost connection is waited out and the sound carries on from where
// it stopped. An audio file plays from its short-lived address; a video plays in YouTube's player
// with its controls, keyboard and related videos off.

class FakeAudio extends EventTarget {
  currentTime = 0;
  duration = Number.NaN;
  volume = 1;
  preload: AudioLike["preload"] = "";
  src = "";
  ended = false;
  playing = false;
  refuse = false;
  loads = 0;
  play(): Promise<void> {
    if (this.refuse) return Promise.reject(new Error("NotAllowedError"));
    this.playing = true;
    return Promise.resolve();
  }
  load(): void {
    this.loads += 1;
  }
  fire(name: string): void {
    this.dispatchEvent(new Event(name));
  }
  /** Plays on to this second, telling the time every half second as a browser does. */
  runTo(seconds: number): void {
    while (this.currentTime < seconds) {
      this.currentTime = Math.min(seconds, this.currentTime + 0.5);
      this.fire("timeupdate");
    }
  }
}

function events(): PartEvents & { readonly seen: string[] } {
  const seen: string[] = [];
  return {
    seen,
    onReady: () => seen.push("ready"),
    onFailed: () => seen.push("failed"),
    onEnded: () => seen.push("ended"),
    onWaiting: (waiting) => seen.push(waiting ? "waiting" : "flowing"),
  };
}

function audioWith(url: string | null = "https://store.test/read/a?x=1") {
  const element = new FakeAudio();
  const told = events();
  const make = (): AudioLike => element;
  return { element, told, player: audioPlayer(url, told, make) };
}

describe("an audio file", () => {
  it("loads from its short-lived address, says when it can play, and plays from the place asked", async () => {
    const { element, told, player } = audioWith();
    expect(element.src).toBe("https://store.test/read/a?x=1");
    expect(element.preload).toBe("auto");
    element.duration = 348;
    element.fire("loadedmetadata");
    expect(told.seen).toEqual(["ready"]);
    expect(await player.play(42)).toBe(true);
    expect(element.currentTime).toBe(42);
    expect(player.duration()).toBe(348);
  });

  it("says it cannot play when it has no address or will not load before it starts", async () => {
    const none = audioWith(null);
    await Promise.resolve();
    expect(none.told.seen).toEqual(["failed"]);
    const broken = audioWith();
    broken.element.fire("error");
    expect(broken.told.seen).toEqual(["failed"]);
  });

  it("plays on when something else pauses it, and stays at the furthest place heard", async () => {
    const { element, player } = audioWith();
    await player.play(0);
    element.runTo(10);
    element.playing = false;
    element.fire("pause");
    expect(element.playing).toBe(true);
    element.currentTime = 2;
    element.fire("seeked");
    expect(element.currentTime).toBe(10);
    element.currentTime = 200;
    element.fire("seeked");
    expect(element.currentTime).toBe(10);
    expect(player.position()).toBe(10);
  });

  it("never goes back to an earlier place when asked to play again", async () => {
    const { element, player } = audioWith();
    await player.play(30);
    await player.play(5);
    expect(element.currentTime).toBe(30);
  });

  it("waits out a lost connection, then carries on from where it stopped", async () => {
    vi.useFakeTimers();
    try {
      const { element, told, player } = audioWith();
      await player.play(0);
      element.runTo(25);
      element.fire("error");
      expect(told.seen).toEqual(["waiting"]);
      element.currentTime = 0;
      await vi.advanceTimersByTimeAsync(3000);
      expect(element.loads).toBe(1);
      expect(element.currentTime).toBe(25);
      expect(told.seen).toEqual(["waiting", "flowing"]);
    } finally {
      vi.useRealTimers();
    }
  });

  it("tells a slow connection and the end, and says when the browser wants a press", async () => {
    const { element, told, player } = audioWith();
    element.fire("waiting");
    element.fire("playing");
    element.fire("ended");
    expect(told.seen).toEqual(["waiting", "flowing", "ended"]);
    element.refuse = true;
    expect(await player.play(0)).toBe(false);
  });

  it("sets the volume out of 100, and lets go of the file when done", () => {
    const { element, told, player } = audioWith();
    player.setVolume(70);
    expect(element.volume).toBe(0.7);
    player.setVolume(250);
    expect(element.volume).toBe(1);
    player.destroy();
    expect(element.src).toBe("");
    element.fire("ended");
    expect(told.seen).toEqual([]);
  });

  it("allows only the small moves a recording makes by itself", () => {
    expect(allowedMove(10, 10.5)).toBe(true);
    expect(allowedMove(10, 9.5)).toBe(true);
    expect(allowedMove(10, 5)).toBe(false);
    expect(allowedMove(10, 30)).toBe(false);
  });
});

type FakeVideo = YouTubeVideo & {
  readonly calls: string[];
  readonly options: YouTubeOptions;
  /** Whether the video goes forward each time its place is read. */
  moving: boolean;
};

function fakeYouTube(): { readonly api: YouTubeApi; readonly made: FakeVideo[] } {
  const made: FakeVideo[] = [];
  class Player implements YouTubeVideo {
    readonly calls: string[] = [];
    readonly frame = document.createElement("iframe");
    constructor(
      readonly element: HTMLElement,
      readonly options: YouTubeOptions,
    ) {
      made.push(this);
    }
    playVideo(): void {
      this.calls.push("play");
    }
    seekTo(seconds: number): void {
      this.calls.push(`seek ${String(seconds)}`);
    }
    moving = false;
    time = 12;
    getCurrentTime(): number {
      if (this.moving) this.time += 0.1;
      return this.time;
    }
    getDuration(): number {
      return 0;
    }
    setVolume(volume: number): void {
      this.calls.push(`volume ${String(volume)}`);
    }
    getIframe(): HTMLIFrameElement {
      return this.frame;
    }
    destroy(): void {
      this.calls.push("destroy");
    }
    unloadModule(name: string): void {
      this.calls.push(`unload ${name}`);
    }
  }
  return { api: { Player }, made };
}

describe("a YouTube video", () => {
  afterEach(() => {
    delete window.YT;
  });

  async function video() {
    const youtube = fakeYouTube();
    window.YT = youtube.api;
    const mount = document.createElement("div");
    const told = events();
    const player = youtubePlayer("abcdefghijk", mount, told);
    await Promise.resolve();
    const made = youtube.made[0];
    if (made === undefined) throw new Error("no player made");
    return { made, told, player };
  }

  it("takes the captions away when it is ready and each time it starts to play", async () => {
    const { made } = await video();
    expect(PLAYER_VARS).toMatchObject({ cc_load_policy: 0 });
    made.options.events.onReady();
    expect(made.calls.filter((call) => call === "unload captions")).toHaveLength(1);
    made.options.events.onStateChange({ data: YT_STATE.playing });
    expect(made.calls.filter((call) => call === "unload captions")).toHaveLength(2);
  });

  it("is YouTube's no-cookie player with its controls, keyboard and related videos off", async () => {
    const { made, told, player } = await video();
    expect(made.options).toMatchObject({ videoId: "abcdefghijk", host: YOUTUBE_HOST });
    expect(made.options.playerVars).toEqual(PLAYER_VARS);
    expect(PLAYER_VARS).toMatchObject({ controls: 0, disablekb: 1, rel: 0, fs: 0 });
    player.setVolume(40);
    made.options.events.onReady();
    expect(made.getIframe().getAttribute("tabindex")).toBe("-1");
    expect(made.calls).toContain("volume 40");
    expect(told.seen).toEqual(["ready"]);
    expect(player.duration()).toBeNull();
    expect(player.position()).toBe(12);
  });

  it("says it plays only when the video is seen to move: the timer starts with the sound", async () => {
    vi.useFakeTimers();
    const { made, player } = await video();
    const heard = vi.fn();
    const played = player.play(0).then(heard);
    // YouTube says "playing" a moment before the sound comes: that word is not enough.
    made.options.events.onStateChange({ data: YT_STATE.playing });
    await vi.advanceTimersByTimeAsync(500);
    expect(heard).not.toHaveBeenCalled();
    made.moving = true;
    await vi.advanceTimersByTimeAsync(200);
    await played;
    expect(heard).toHaveBeenCalledWith(true);
  });

  it("plays from the place asked, plays on when paused, and tells its end and its errors", async () => {
    const { made, told, player } = await video();
    vi.useFakeTimers();
    const played = player.play(30);
    made.moving = true;
    made.options.events.onStateChange({ data: YT_STATE.playing });
    await vi.advanceTimersByTimeAsync(300);
    expect(await played).toBe(true);
    made.moving = false;
    const plays = (): string[] => made.calls.filter((call) => !call.startsWith("unload"));
    expect(plays()).toEqual(["seek 30", "play"]);
    made.options.events.onStateChange({ data: YT_STATE.paused });
    expect(plays()).toEqual(["seek 30", "play", "play"]);
    made.options.events.onStateChange({ data: YT_STATE.buffering });
    made.options.events.onStateChange({ data: YT_STATE.playing });
    made.options.events.onStateChange({ data: YT_STATE.ended });
    made.options.events.onError();
    expect(told.seen).toEqual(["flowing", "waiting", "flowing", "ended", "failed"]);
    player.destroy();
    expect(made.calls).toContain("destroy");
  });

  it("loads YouTube's script once, from YouTube only, when no player is there yet", () => {
    const mount = document.createElement("div");
    youtubePlayer("abcdefghijk", mount, events());
    youtubePlayer("Zyxwvutsrqp", mount, events());
    const scripts = [...document.head.querySelectorAll("script")].filter(
      (script) => script.src === YOUTUBE_API,
    );
    expect(scripts).toHaveLength(1);
  });

  it("cannot play without a place to be drawn", async () => {
    const told = events();
    youtubePlayer("abcdefghijk", null, told);
    await Promise.resolve();
    expect(told.seen).toEqual(["failed"]);
  });
});

// Decision 204: a part plays a stretch of the Test's one recording, from its `from` to its `to`.
describe("a part's stretch of the one recording", () => {
  afterEach(() => {
    vi.useRealTimers();
    delete window.YT;
  });

  function stretched(from: number, to: number) {
    const element = new FakeAudio();
    const told = events();
    const player = stretchPlayer(
      (inner) => audioPlayer("https://store.test/read/a", inner, () => element),
      { from, to },
      told,
    );
    return { element, told, player };
  }

  it("starts at the part's place in the recording and tells the place within the part", async () => {
    const { element, player } = stretched(390, 780);
    expect(await player.play(0)).toBe(true);
    expect(element.currentTime).toBe(390);
    element.runTo(400);
    expect(player.position()).toBe(10);
    expect(player.duration()).toBe(390);
  });

  it("goes back into the part from a kept place, never before its start", async () => {
    const { element, player } = stretched(390, 780);
    await player.play(25);
    expect(element.currentTime).toBe(415);
  });

  it("ends the part once at its end, even when the recording plays on", async () => {
    vi.useFakeTimers();
    const { element, told, player } = stretched(390, 395);
    await player.play(0);
    element.runTo(396);
    vi.advanceTimersByTime(1000);
    element.fire("ended");
    vi.advanceTimersByTime(1000);
    expect(told.seen.filter((seen) => seen === "ended")).toEqual(["ended"]);
    expect(player.position()).toBe(5);
    player.destroy();
  });

  it("asks YouTube itself to start and stop at the part's times", async () => {
    const youtube = fakeYouTube();
    window.YT = youtube.api;
    youtubePlayer("abcdefghijk", document.createElement("div"), events(), { from: 390.4, to: 780 });
    await Promise.resolve();
    expect(youtube.made[0]?.options.playerVars).toEqual({ ...PLAYER_VARS, start: 390, end: 780 });
  });
});
