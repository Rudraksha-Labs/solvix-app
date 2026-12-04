import { durationSeconds, youtubeCheck, type Fetch } from "./video-check";

/**
 * Ticket 26 (story 220): a YouTube video id is checked when it is saved: does the video exist,
 * can it be played inside Solvix, and how long is it. Asked of YouTube's Data API when Solvix
 * has a key, otherwise of YouTube's oEmbed address (which cannot tell the length). Never a
 * network call here: the fetch is a fake that answers as YouTube does.
 */

type Seen = { readonly url: URL };

function fakeFetch(answer: (url: URL) => Response): { fetch: Fetch; seen: Seen[] } {
  const seen: Seen[] = [];
  const fetch: Fetch = (input) => {
    const url = new URL(input);
    seen.push({ url });
    return Promise.resolve().then(() => answer(url));
  };
  return { fetch, seen };
}

const json = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

function video(status: Record<string, unknown>, duration = "PT4M12S"): Record<string, unknown> {
  return {
    items: [
      {
        status: {
          uploadStatus: "processed",
          privacyStatus: "unlisted",
          embeddable: true,
          ...status,
        },
        contentDetails: { duration },
      },
    ],
  };
}

describe("durationSeconds", () => {
  it.each([
    ["PT4M12S", 252],
    ["PT1H2M3S", 3723],
    ["PT45S", 45],
    ["PT30M", 1800],
    ["P0D", 0],
    ["P1DT1S", 86_401],
  ])("reads %s as %d seconds", (iso, seconds) => {
    expect(durationSeconds(iso)).toBe(seconds);
  });

  it.each(["", "4:12", "PT", "PTXM", "1H", "P", "PT1HT2M", "P1M", "PT1S2H"])(
    "cannot read %j",
    (iso) => {
      expect(durationSeconds(iso)).toBeNull();
    },
  );
});

describe("youtubeCheck with a Data API key", () => {
  it("says an unlisted, embeddable video plays, with its length", async () => {
    const { fetch, seen } = fakeFetch(() => json(video({})));
    const check = youtubeCheck({ apiKey: "the-key-1234", fetch });
    await expect(check("abcdefghijk")).resolves.toEqual({
      state: "plays",
      seconds: 252,
      listed: "unlisted",
    });
    const asked = seen[0]?.url;
    expect(asked?.origin).toBe("https://www.googleapis.com");
    expect(asked?.pathname).toBe("/youtube/v3/videos");
    expect(asked?.searchParams.get("id")).toBe("abcdefghijk");
    expect(asked?.searchParams.get("part")).toBe("contentDetails,status");
    expect(asked?.searchParams.get("fields")).toBe(
      "items(status(uploadStatus,privacyStatus,embeddable),contentDetails(duration))",
    );
  });

  it("says a public video plays", async () => {
    const { fetch } = fakeFetch(() => json(video({ privacyStatus: "public" }, "PT1M")));
    await expect(youtubeCheck({ apiKey: "the-key-1234", fetch })("abcdefghijk")).resolves.toEqual({
      state: "plays",
      seconds: 60,
      listed: "public",
    });
  });

  it.each([
    [{ items: [] }, "the YouTube video is private or removed"],
    [video({ privacyStatus: "private" }), "the YouTube video is private or removed"],
    [video({ uploadStatus: "deleted" }), "the YouTube video is private or removed"],
    [video({ uploadStatus: "rejected" }), "the YouTube video is private or removed"],
    [video({ uploadStatus: "uploaded" }), "the YouTube video is still being processed"],
    [
      video({ embeddable: false }),
      "the YouTube video cannot be played on other sites (embedding is switched off)",
    ],
  ])("says what is wrong: %j", async (body, problem) => {
    const { fetch } = fakeFetch(() => json(body));
    await expect(youtubeCheck({ apiKey: "the-key-1234", fetch })("abcdefghijk")).resolves.toEqual({
      state: "broken",
      problem,
    });
  });

  it.each([
    ["a refused key", () => json({ error: { code: 403 } }, 403)],
    ["a server error", () => json({}, 500)],
    ["an answer of another shape", () => json({ items: [{ nothing: true }] })],
    ["an answer with fields not asked for", () => json({ ...video({}), etag: "x" })],
    ["not JSON", () => new Response("<html>", { status: 200 })],
    [
      "no connection",
      () => {
        throw new TypeError("fetch failed");
      },
    ],
  ])("knows nothing after %s, so the recording is not marked broken", async (_what, answer) => {
    const { fetch } = fakeFetch(answer);
    await expect(youtubeCheck({ apiKey: "the-key-1234", fetch })("abcdefghijk")).resolves.toEqual({
      state: "unknown",
    });
  });
});

describe("youtubeCheck without a key (oEmbed)", () => {
  it("says a video that can be embedded plays, its length not known", async () => {
    const { fetch, seen } = fakeFetch(() => json({ type: "video", title: "Part 1" }));
    await expect(youtubeCheck({ fetch })("abcdefghijk")).resolves.toEqual({
      state: "plays",
      seconds: null,
      listed: null,
    });
    const asked = seen[0]?.url;
    expect(asked?.origin).toBe("https://www.youtube.com");
    expect(asked?.pathname).toBe("/oembed");
    expect(asked?.searchParams.get("url")).toBe("https://www.youtube.com/watch?v=abcdefghijk");
  });

  it.each([
    [404, "the YouTube video is private or removed"],
    [400, "the YouTube video is private or removed"],
    [401, "the YouTube video is private or cannot be played on other sites"],
    [403, "the YouTube video is private or cannot be played on other sites"],
  ])("answers %d as broken", async (status, problem) => {
    const { fetch } = fakeFetch(() => new Response("", { status }));
    await expect(youtubeCheck({ fetch })("abcdefghijk")).resolves.toEqual({
      state: "broken",
      problem,
    });
  });

  it.each([429, 500, 503])("knows nothing after %d", async (status) => {
    const { fetch } = fakeFetch(() => new Response("", { status }));
    await expect(youtubeCheck({ fetch })("abcdefghijk")).resolves.toEqual({ state: "unknown" });
  });

  it("never asks about something that is not a video id", async () => {
    const { fetch, seen } = fakeFetch(() => json({}));
    await expect(youtubeCheck({ fetch })("x/../../admin?a=b")).resolves.toEqual({
      state: "broken",
      problem: "the YouTube video id is not a video id",
    });
    expect(seen).toHaveLength(0);
  });
});
