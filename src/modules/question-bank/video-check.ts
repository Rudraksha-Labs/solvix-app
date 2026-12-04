import { z } from "zod";

import { getEnv } from "@/lib/env";

/**
 * The YouTube check (story 220; ADR 0005): does a video exist, can it be played inside Solvix,
 * and how long is it. A port, so tests never reach YouTube. With a Data API key YouTube says all
 * three; without one its oEmbed address says whether the video can be embedded, not its length.
 * Only a clear answer marks a video broken: an unreachable or confused YouTube is "unknown", and
 * the recording keeps what was last known. The key is never logged or returned.
 */

export type VideoFacts =
  | {
      readonly state: "plays";
      readonly seconds: number | null;
      readonly listed: "unlisted" | "public" | null;
    }
  | { readonly state: "broken"; readonly problem: string }
  | { readonly state: "unknown" };

export type VideoCheck = (videoId: string) => Promise<VideoFacts>;

/** As much of `fetch` as the check uses. */
export type Fetch = (url: string, init: { readonly signal: AbortSignal }) => Promise<Response>;

export type YoutubeCheckConfig = { readonly apiKey?: string | undefined; readonly fetch: Fetch };

const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;
const TIMEOUT_MS = 10_000;
const UNKNOWN: VideoFacts = { state: "unknown" };

export const VIDEO_WORDS = {
  gone: "the YouTube video is private or removed",
  notEmbeddable: "the YouTube video cannot be played on other sites (embedding is switched off)",
  privateOrNotEmbeddable: "the YouTube video is private or cannot be played on other sites",
  processing: "the YouTube video is still being processed",
  notAnId: "the YouTube video id is not a video id",
} as const;

const broken = (problem: string): VideoFacts => ({ state: "broken", problem });

/** One piece of an ISO 8601 duration: an amount with its unit, or the T before the time. */
const PIECE = /\d+[DHMS]|T/g;
const ORDER = "DTHMS";
const UNIT_SECONDS: Readonly<Record<string, number>> = { D: 86_400, H: 3600, M: 60, S: 1 };

function piecesOf(iso: string): readonly string[] | null {
  if (!iso.startsWith("P")) return null;
  const body = iso.slice(1);
  const pieces = [...body.matchAll(PIECE)].map((found) => found[0]);
  return pieces.length > 0 && pieces.join("") === body && pieces.at(-1) !== "T" ? pieces : null;
}

/** Each unit once, in order: days, then T, then hours, minutes and seconds. */
function inOrder(pieces: readonly string[]): boolean {
  const ranks = pieces.map((piece) => ORDER.indexOf(piece.slice(-1)));
  const timed = ranks.includes(ORDER.indexOf("T"));
  return ranks.every(
    (rank, index) => (index === 0 || rank > (ranks[index - 1] ?? rank)) && (rank < 2 || timed),
  );
}

/** Seconds in an ISO 8601 duration as YouTube gives it ("PT4M12S"); null when unreadable. */
export function durationSeconds(iso: string): number | null {
  const pieces = piecesOf(iso);
  if (pieces === null || !inOrder(pieces)) return null;
  return pieces.reduce(
    (total, piece) => total + Number(piece.slice(0, -1)) * (UNIT_SECONDS[piece.slice(-1)] ?? 0),
    0,
  );
}

/**
 * YouTube's answer, cut down by the `fields` it is asked for, so it holds only these and an
 * unexpected field is refused like any other input (ADR 0010).
 */
const VIDEO_FIELDS =
  "items(status(uploadStatus,privacyStatus,embeddable),contentDetails(duration))";

const videosSchema = z.strictObject({
  items: z.array(
    z.strictObject({
      status: z.strictObject({
        uploadStatus: z.string(),
        privacyStatus: z.string(),
        embeddable: z.boolean(),
      }),
      contentDetails: z.strictObject({ duration: z.string() }),
    }),
  ),
});

type VideoItem = z.infer<typeof videosSchema>["items"][number];

function factsOfItem(item: VideoItem | undefined): VideoFacts {
  if (item === undefined || item.status.privacyStatus === "private")
    return broken(VIDEO_WORDS.gone);
  const { uploadStatus, privacyStatus, embeddable } = item.status;
  if (uploadStatus === "uploaded") return broken(VIDEO_WORDS.processing);
  if (uploadStatus !== "processed") return broken(VIDEO_WORDS.gone);
  if (!embeddable) return broken(VIDEO_WORDS.notEmbeddable);
  return {
    state: "plays",
    seconds: durationSeconds(item.contentDetails.duration),
    listed:
      privacyStatus === "public" ? "public" : privacyStatus === "unlisted" ? "unlisted" : null,
  };
}

async function askDataApi(
  config: YoutubeCheckConfig,
  apiKey: string,
  id: string,
): Promise<VideoFacts> {
  const url = new URL("https://www.googleapis.com/youtube/v3/videos");
  const query = { part: "contentDetails,status", id, fields: VIDEO_FIELDS, key: apiKey };
  url.search = new URLSearchParams(query).toString();
  const response = await config.fetch(url.toString(), { signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!response.ok) return UNKNOWN;
  const parsed = videosSchema.safeParse(await response.json());
  return parsed.success ? factsOfItem(parsed.data.items[0]) : UNKNOWN;
}

const OEMBED_BROKEN: Readonly<Partial<Record<number, string>>> = {
  400: VIDEO_WORDS.gone,
  404: VIDEO_WORDS.gone,
  401: VIDEO_WORDS.privateOrNotEmbeddable,
  403: VIDEO_WORDS.privateOrNotEmbeddable,
};

async function askOembed(config: YoutubeCheckConfig, id: string): Promise<VideoFacts> {
  const url = new URL("https://www.youtube.com/oembed");
  const watch = `https://www.youtube.com/watch?v=${id}`;
  url.search = new URLSearchParams({ format: "json", url: watch }).toString();
  const response = await config.fetch(url.toString(), { signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (response.ok) return { state: "plays", seconds: null, listed: null };
  const problem = OEMBED_BROKEN[response.status];
  return problem === undefined ? UNKNOWN : broken(problem);
}

/** The check against YouTube itself. */
export function youtubeCheck(config: YoutubeCheckConfig): VideoCheck {
  return async (videoId) => {
    if (!VIDEO_ID.test(videoId)) return broken(VIDEO_WORDS.notAnId);
    try {
      return config.apiKey === undefined
        ? await askOembed(config, videoId)
        : await askDataApi(config, config.apiKey, videoId);
    } catch {
      return UNKNOWN;
    }
  };
}

let shared: VideoCheck | undefined;

/** This process's YouTube check, from the checked environment on first use. */
export function videoCheck(): VideoCheck {
  shared ??= youtubeCheck({
    apiKey: getEnv().YOUTUBE_API_KEY,
    fetch: (url, init) => fetch(url, init),
  });
  return shared;
}
