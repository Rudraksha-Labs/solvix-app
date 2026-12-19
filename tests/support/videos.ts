import type { VideoCheck, VideoFacts } from "@/modules/question-bank";

/**
 * Fake YouTube checks (ticket 26): no test ever reaches YouTube. `playingVideos` says every video
 * plays, unlisted, for 4 minutes 12 seconds; `videosSaying` answers each id as told (plays when
 * not told) and counts the questions asked.
 */
/** A video that plays, an hour long: longer than any Listening Test's parts (decision 204). */
export const PLAYING: VideoFacts = { state: "plays", seconds: 3600, listed: "unlisted" };

export const playingVideos: VideoCheck = () => Promise.resolve(PLAYING);

export type FakeVideos = {
  readonly check: VideoCheck;
  readonly set: (videoId: string, facts: VideoFacts) => void;
  readonly asked: () => readonly string[];
};

export function videosSaying(answers: Readonly<Record<string, VideoFacts>> = {}): FakeVideos {
  const told = new Map(Object.entries(answers));
  const asked: string[] = [];
  return {
    check: (videoId) => {
      asked.push(videoId);
      return Promise.resolve(told.get(videoId) ?? PLAYING);
    },
    set: (videoId, facts) => void told.set(videoId, facts),
    asked: () => [...asked],
  };
}
