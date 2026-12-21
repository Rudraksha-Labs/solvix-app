import type { SheetRecording } from "@/modules/attempts";

import {
  audioPlayer,
  type MakePlayers,
  type PartEvents,
  type PartPlayer,
  type PartSetup,
} from "./players";
import { youtubePlayer } from "./youtube";

/**
 * The parts of a Listening Test as stretches of its one recording (decisions 204 and 246), and
 * the real players: one for each recording, shared by its parts.
 */

/** Where a part starts and ends in the Test's one recording, in seconds (decision 204). */
export type Stretch = { readonly from: number; readonly to: number };

/** How often the place is looked at to end a part at its `to`. */
const END_CHECK_MS = 100;

type StretchState = { ended: boolean; timer: number | undefined };

/** A part of the recording, and what it tells the engine. */
export type StretchPart = { readonly stretch: Stretch; readonly events: PartEvents };

/**
 * The one player's events, told to its parts: ready and failed to every part, the end and a
 * held-up connection to the part playing now.
 */
function routed(
  parts: readonly StretchPart[],
  active: () => number,
  end: (index: number) => void,
): PartEvents {
  const each = (tell: (events: PartEvents) => void) => () => {
    parts.forEach(({ events }) => {
      tell(events);
    });
  };
  return {
    onReady: each((events) => {
      events.onReady();
    }),
    onFailed: each((events) => {
      events.onFailed();
    }),
    onEnded: () => {
      end(active());
    },
    onWaiting: (waiting) => {
      parts[active()]?.events.onWaiting(waiting);
    },
  };
}

/**
 * Parts as stretches of one recording, all played by one player (decisions 204 and 246): a part
 * plays from its `from` plus the place asked, tells the place within the part, and ends once, at
 * its `to`, even when the recording plays on (or at the recording's own end, whichever comes
 * first); the player is then paused for the checking time. One player means the browser's leave
 * to play, given by the press on "Start the recording", holds for every later part.
 */
export function stretchPlayers(
  make: (events: PartEvents) => PartPlayer,
  parts: readonly StretchPart[],
): readonly PartPlayer[] {
  const states: StretchState[] = parts.map(() => ({ ended: false, timer: undefined }));
  const shared = { active: 0, destroyed: false };
  const end = (index: number): void => {
    const state = states[index];
    if (state === undefined) return;
    window.clearInterval(state.timer);
    if (state.ended) return;
    state.ended = true;
    inner.stop();
    parts[index]?.events.onEnded();
  };
  const inner = make(routed(parts, () => shared.active, end));
  return parts.map(({ stretch }, index) =>
    stretchOf(inner, stretch, {
      play: () => {
        shared.active = index;
      },
      end: () => {
        end(index);
      },
      timer: (timer) => {
        const state = states[index];
        if (state !== undefined) state.timer ??= timer();
      },
      destroy: () => {
        window.clearInterval(states[index]?.timer);
        if (shared.destroyed) return;
        shared.destroyed = true;
        inner.destroy();
      },
    }),
  );
}

type StretchHooks = {
  readonly play: () => void;
  readonly end: () => void;
  readonly timer: (make: () => number) => void;
  readonly destroy: () => void;
};

/** One part's view of the shared player. */
function stretchOf(inner: PartPlayer, stretch: Stretch, hooks: StretchHooks): PartPlayer {
  const length = stretch.to - stretch.from;
  return {
    play: async (place) => {
      hooks.play();
      const playing = await inner.play(stretch.from + Math.max(0, place));
      hooks.timer(() =>
        window.setInterval(() => {
          if (inner.position() >= stretch.to) hooks.end();
        }, END_CHECK_MS),
      );
      return playing;
    },
    position: () => Math.min(length, Math.max(0, inner.position() - stretch.from)),
    duration: () => length,
    setVolume: inner.setVolume,
    stop: inner.stop,
    destroy: hooks.destroy,
  };
}

/** A part as a stretch of the recording, in a player of its own (decision 204). */
export function stretchPlayer(
  make: (events: PartEvents) => PartPlayer,
  stretch: Stretch,
  events: PartEvents,
): PartPlayer {
  const [player] = stretchPlayers(make, [{ stretch, events }]);
  if (player === undefined) throw new Error("A stretch makes one player.");
  return player;
}

/** What makes two parts the same recording: the same file, or the same video. */
const sourceOf = (recording: SheetRecording): string =>
  recording.kind === "audio" ? `audio ${recording.url ?? ""}` : `youtube ${recording.videoId}`;

/** The parts' indexes, grouped by recording, in the order each recording first comes. */
function bySource(parts: readonly PartSetup[]): readonly (readonly number[])[] {
  const groups = new Map<string, number[]>();
  parts.forEach((part, index) => {
    const key = sourceOf(part.recording);
    groups.set(key, [...(groups.get(key) ?? []), index]);
  });
  return [...groups.values()];
}

/** The player of one recording, drawn where its first part's video goes. */
function sourcePlayer(first: PartSetup, shared: boolean): (events: PartEvents) => PartPlayer {
  const { recording, mount } = first;
  return (inner) =>
    recording.kind === "audio"
      ? audioPlayer(recording.url, inner)
      : youtubePlayer(
          recording.videoId,
          mount,
          inner,
          shared ? { from: recording.from } : recording,
        );
}

/**
 * The real players (decision 246): one audio element or one YouTube player for each recording,
 * shared by the parts that are stretches of it; each part a stretch.
 */
export const makePlayers: MakePlayers = (parts) => {
  const players = new Map<number, PartPlayer>();
  bySource(parts).forEach((indexes) => {
    const first = parts[indexes[0] ?? 0];
    if (first === undefined) return;
    const made = stretchPlayers(
      sourcePlayer(first, indexes.length > 1),
      indexes.flatMap((index) => {
        const part = parts[index];
        return part === undefined ? [] : [{ stretch: part.recording, events: part.events }];
      }),
    );
    indexes.forEach((index, at) => {
      const player = made[at];
      if (player !== undefined) players.set(index, player);
    });
  });
  return parts.flatMap((_part, index) => {
    const player = players.get(index);
    return player === undefined ? [] : [player];
  });
};
