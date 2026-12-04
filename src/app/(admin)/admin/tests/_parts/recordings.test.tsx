import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";

import { ToastProvider } from "@/components/toast/toast";
import type { BankRow, PartRecording } from "@/modules/question-bank";

import { BankList } from "./bank-list";
import { youtubeAddress } from "./recording-player";
import { Recordings } from "./recordings";

// Ticket 26 (stories 209, 220 and 233; prototype: Admin, Question Bank's Recording column and a
// Listening Test's page): whether each recording plays, as a word and an icon; Play opens the
// recording only when asked; "Check the recordings again" asks the server and says what it found.

const actions = vi.hoisted(() => ({
  publishTestAction: vi.fn(),
  hideTestAction: vi.fn(),
  copyTestAction: vi.fn(),
  deleteTestAction: vi.fn(),
  checkRecordingsAction: vi.fn(),
}));
vi.mock("../actions", () => actions);
const router = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

const ID = "0b9f8a3c-2f4e-4c55-9a1d-7d2e3f4a5b6c";

const part = (change: Partial<PartRecording>): PartRecording => ({
  part: 1,
  source: "audio",
  ref: "part-1.mp3",
  state: "plays",
  fileId: "5d0c3b8a-1f2e-4a3b-9c4d-5e6f7a8b9c0d",
  seconds: null,
  listed: null,
  problem: null,
  ...change,
});

const PARTS: readonly PartRecording[] = [
  part({}),
  part({
    part: 2,
    source: "youtube",
    ref: "abcdefghijk",
    fileId: null,
    seconds: 252,
    listed: "unlisted",
  }),
  part({
    part: 3,
    source: "youtube",
    ref: "Zyxwvutsrqp",
    fileId: null,
    state: "broken",
    problem: "the YouTube video is private or removed",
  }),
  part({ part: 4, ref: "part-4.mp3", fileId: null, state: "missing" }),
];

const AUDIO_URL = "https://store.test/read/files/a?type=audio%2Fmpeg";

function show(parts: readonly PartRecording[] = PARTS): void {
  render(
    <ToastProvider>
      <Recordings testId={ID} parts={parts} addresses={[{ part: 1, url: AUDIO_URL }]} />
    </ToastProvider>,
  );
}

beforeEach(() => {
  actions.checkRecordingsAction.mockReset();
  router.refresh.mockReset();
});

describe("a Listening Test's recordings", () => {
  it("shows each part, where its recording is and whether it plays", () => {
    show();
    const parts = within(screen.getByRole("region", { name: "Recordings" })).getAllByRole(
      "listitem",
    );
    expect(parts).toHaveLength(4);
    expect(parts[0]).toHaveTextContent("Part 1: the recording");
    expect(parts[0]).toHaveTextContent("An audio file: part-1.mp3");
    expect(parts[0]).toHaveTextContent("Plays");
    expect(parts[1]).toHaveTextContent("Plays, 4 min 12 s, unlisted");
    expect(parts[1]).toHaveTextContent("A YouTube video: abcdefghijk");
    expect(parts[2]).toHaveTextContent("Cannot be played: the YouTube video is private or removed");
    expect(parts[2]).toHaveTextContent("Students cannot take this part until the recording plays.");
    expect(parts[3]).toHaveTextContent("No file yet: add it under Pictures and recordings");
  });

  it("offers Play only for what can be played, and loads nothing until it is pressed", () => {
    show();
    const plays = screen.getAllByRole("button", { name: /^Play / });
    expect(plays.map((button) => button.getAttribute("aria-label"))).toEqual([
      "Play Part 1: the recording",
      "Play Part 2: the recording",
      "Play Part 3: the recording",
    ]);
    expect(document.querySelector("audio, iframe")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Play Part 1: the recording" }));
    expect(document.querySelector("audio")).toHaveAttribute("src", AUDIO_URL);
    expect(document.querySelector("audio")).toHaveAttribute("controls");
    fireEvent.click(screen.getByRole("button", { name: "Play Part 2: the recording" }));
    expect(screen.getByTitle("Part 2: the recording")).toHaveAttribute(
      "src",
      youtubeAddress("abcdefghijk"),
    );
  });

  it("says The recording for an Express Test's one part", () => {
    show([part({})]);
    expect(screen.getByRole("heading", { name: "The recording" })).toBeInTheDocument();
  });

  it("shows nothing for a Test with no recordings", () => {
    show([]);
    expect(screen.queryByRole("region", { name: "Recordings" })).toBeNull();
  });

  it("checks again, says what it found and shows the page again", async () => {
    actions.checkRecordingsAction.mockResolvedValue({
      ok: true,
      data: { ok: true, plays: 3, broken: 1, unchecked: 0 },
    });
    show();
    fireEvent.click(screen.getByRole("button", { name: "Check the recordings again" }));
    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent(
        "Checked. 1 recording cannot be played.",
      );
    });
    const sent: unknown = actions.checkRecordingsAction.mock.calls[0]?.[1];
    expect(sent instanceof FormData ? sent.get("testId") : null).toBe(ID);
    expect(router.refresh).toHaveBeenCalled();
  });

  it("says plainly when the check could not be made", async () => {
    actions.checkRecordingsAction.mockResolvedValue({ ok: true, data: { problem: "not-found" } });
    show();
    fireEvent.click(screen.getByRole("button", { name: "Check the recordings again" }));
    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent(
        "The recordings could not be checked. Try again.",
      );
    });
  });

  it("asks YouTube's no-cookie player for the video id only", () => {
    expect(youtubeAddress("abc-def_123")).toBe(
      "https://www.youtube-nocookie.com/embed/abc-def_123?rel=0&modestbranding=1",
    );
  });
});

describe("the Question Bank list's Recording column (story 209)", () => {
  const row = (change: Partial<BankRow>): BankRow => ({
    id: ID,
    title: "Joining the library",
    module: "listening",
    kind: "express",
    state: "published",
    size: "5 questions",
    problems: [],
    timesTaken: 3,
    recording: "plays",
    ...change,
  });

  it.each([
    ["plays", "Plays"],
    ["broken", "Cannot be played"],
    ["unchecked", "Not checked"],
    ["missing", "No recording yet"],
  ] as const)("shows %s as %s", (recording, words) => {
    render(<BankList rows={[row({ recording })]} />);
    expect(screen.getByRole("listitem")).toHaveTextContent(words);
  });

  it("says No recording for a Test of another Module", () => {
    render(<BankList rows={[row({ module: "reading", recording: null })]} />);
    expect(screen.getByRole("listitem")).toHaveTextContent("No recording");
  });
});
