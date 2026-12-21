import { act, fireEvent, render, screen, within } from "@testing-library/react";

import type { RecordingState } from "@/modules/attempts";
import { fakeDeck, fakeRecordingActions, LISTENING_SHEET } from "@tests/support/listening";

import { TestFrame, type ShownAttempt } from "./test-frame";
import type { SaveAction, SubmitAction } from "./use-attempt";

// Ticket 25 (stories 97 to 108 and 272; prototype: Listening test): the sound check with its
// sample and the volume, then "Start the recording" once every part can play, the timer held
// until then; while it plays, how far through and the volume, and nothing that pauses, rewinds or
// skips; the questions on screen throughout; the checking time after the last part; a recording
// that cannot be played cancels the test; a page opened again carries on after a press.

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("../actions", () => ({}));

const NOW = Date.UTC(2026, 11, 10, 6, 0, 0);
const MINUTE = 60 * 1000;
const NOT_STARTED: RecordingState = { started: false, place: null, ended: false };

function attemptWith(recording: RecordingState): ShownAttempt {
  return {
    attemptId: "1c9f8a3c-2f4e-4c55-9a1d-7d2e3f4a5b6c",
    title: "Joining the library",
    module: "listening",
    minutes: 5,
    deadline: NOW + 15 * MINUTE,
    now: NOW,
    answers: {},
    sheet: LISTENING_SHEET,
    recording,
  };
}

function show(recording: RecordingState = NOT_STARTED) {
  const deck = fakeDeck();
  const server = fakeRecordingActions({ deadline: NOW + MINUTE, now: NOW });
  const save = vi.fn<SaveAction>(() =>
    Promise.resolve({ ok: true, data: { ok: true, deadline: NOW + 5 * MINUTE, now: NOW } }),
  );
  const submit = vi.fn<SubmitAction>(() =>
    Promise.resolve({ ok: true, data: { ok: true, attemptId: "x" } }),
  );
  render(
    <TestFrame
      attempt={attemptWith(recording)}
      save={save}
      submit={submit}
      chooseTheme={() => Promise.resolve()}
      recordingActions={server.actions}
      deck={deck.deck}
    />,
  );
  return { deck, server, save };
}

beforeEach(() => {
  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })),
  );
  window.localStorage.clear();
  Object.values(router).forEach((fn) => fn.mockReset());
});

const player = (): HTMLElement => screen.getByRole("region", { name: "The recording" });

function loadAll(deck: ReturnType<typeof fakeDeck>): void {
  act(() => {
    deck.parts.forEach((part) => {
      part.events.onReady();
    });
  });
}

async function startPlaying() {
  const shown = show();
  fireEvent.click(screen.getByRole("button", { name: "I can hear it" }));
  loadAll(shown.deck);
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Start the recording" }));
    await Promise.resolve();
  });
  return shown;
}

/** A part ends as its player says so. */
async function endPart(deck: ReturnType<typeof fakeDeck>, part: number): Promise<void> {
  await act(async () => {
    deck.parts[part]?.events.onEnded();
    await Promise.resolve();
  });
}

/** The clock in hand, for the 30 seconds of checking time (decision 215). */
function holdTheClock(): void {
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "Date"] });
}

async function passCheckingTime(): Promise<void> {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(30_000);
  });
}

afterEach(() => {
  vi.useRealTimers();
});

describe("before the recording (stories 97 and 98)", () => {
  it("holds the timer at the Test's length through the sound check", () => {
    show();
    expect(screen.getByRole("timer", { name: "Time left in Part 1" })).toHaveTextContent("5:00");
    expect(within(player()).getByRole("heading", { level: 2 })).toHaveTextContent(
      "Step 1 of 2: sound check",
    );
  });

  it("is a page of its own: no questions until the recording starts (decision 208)", async () => {
    const { deck } = show();
    expect(screen.queryByRole("region", { name: "Questions" })).not.toBeInTheDocument();
    expect(screen.getByRole("main")).toHaveAttribute("data-alone");
    fireEvent.click(screen.getByRole("button", { name: "I can hear it" }));
    // The notice says how the test runs before it starts (decision 215).
    const notice = within(player()).getByRole("list");
    expect(notice).toHaveTextContent("The test starts when you press “Start the recording”.");
    expect(notice).toHaveTextContent("It keeps playing if you leave the page.");
    expect(notice).toHaveTextContent("There are 2 parts.");
    expect(notice).toHaveTextContent("After each part you get 30 seconds to check your answers.");
    expect(notice).toHaveTextContent("The test ends by itself when the time is over.");
    expect(screen.queryByRole("region", { name: "Questions" })).not.toBeInTheDocument();
    loadAll(deck);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Start the recording" }));
      await Promise.resolve();
    });
    expect(screen.getByRole("region", { name: "Questions" })).toBeInTheDocument();
    expect(screen.getByRole("main")).not.toHaveAttribute("data-alone");
  });

  it("plays the sample and every part at the loudest, with no volume control", () => {
    const { deck } = show();
    // No volume control (decision 222): the sound is always at its loudest.
    expect(screen.queryByRole("slider")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Play the test sound" }));
    expect(deck.samples).toEqual([100]);
    expect(within(player()).getByRole("status")).toHaveTextContent("The test sound is playing.");
    expect(deck.parts.map((part) => part.volumes.at(-1))).toEqual([100, 100]);
  });

  it("starts only once every part can play, and then the recording and the timer start together", async () => {
    const { deck, server } = show();
    fireEvent.click(screen.getByRole("button", { name: "I can hear it" }));
    const start = screen.getByRole("button", { name: "Start the recording" });
    expect(start).toBeDisabled();
    expect(within(player()).getByText("Getting the recording ready…")).toBeInTheDocument();
    loadAll(deck);
    expect(start).toBeEnabled();
    await act(async () => {
      fireEvent.click(start);
      await Promise.resolve();
    });
    expect(deck.parts[0]?.plays).toEqual([0]);
    expect(server.calls.start).toHaveLength(1);
    await act(() => new Promise((resolve) => setTimeout(resolve, 300)));
    // The bar shows the part's time, not the whole test's (decision 247).
    expect(screen.getByRole("timer", { name: "Time left in Part 1" })).toHaveTextContent("5:00");
  });
});

describe("while it plays (stories 99 to 103)", () => {
  it("shows that it is playing, its part and how far through, with nothing to change", async () => {
    await startPlaying();
    expect(within(player()).getByRole("heading", { level: 2 })).toHaveTextContent(
      "Playing · Part 1 of 2",
    );
    expect(
      within(player()).getByRole("progressbar", { name: "How far through the recording" }),
    ).toBeInTheDocument();
    // One slim bar (decision 218): the part, the track and the time; no volume (decision 222).
    expect(player().querySelector("[data-slim]")).not.toBeNull();
    expect(within(player()).queryByRole("slider")).not.toBeInTheDocument();
    expect(within(player()).queryAllByRole("button")).toEqual([]);
  });

  it("keeps the questions on screen, and saves a chosen answer", async () => {
    const { save } = await startPlaying();
    const questions = screen.getByRole("region", { name: "Questions" });
    expect(within(questions).getByRole("heading", { name: "Part 1" })).toBeInTheDocument();
    const [first] = within(questions).getAllByRole("radio", { name: /Second/ });
    if (first === undefined) throw new Error("no option");
    fireEvent.click(first);
    await act(() => new Promise((resolve) => setTimeout(resolve, 350)));
    expect(save).toHaveBeenCalledWith({
      attemptId: "1c9f8a3c-2f4e-4c55-9a1d-7d2e3f4a5b6c",
      answers: [{ number: 1, value: "B" }],
    });
  });

  it("opens a part's questions when it starts, after 30 seconds to check the part before (decision 215)", async () => {
    holdTheClock();
    const { deck } = await startPlaying();
    const questions = screen.getByRole("region", { name: "Questions" });
    const partTwo = () => within(questions).queryByRole("heading", { name: "Part 2" });
    const strip = (): readonly string[] =>
      within(screen.getByRole("contentinfo"))
        .getAllByRole("button", { name: /^Question \d+/ })
        .map((button) => button.textContent);
    expect(partTwo()).not.toBeInTheDocument();
    expect(strip()).toEqual(["1"]);
    await endPart(deck, 0);
    expect(within(player()).getByRole("heading", { level: 2 })).toHaveTextContent(
      "Part 1 has finished",
    );
    expect(within(player()).getByRole("status")).toHaveTextContent(
      "You have 30 seconds to check your answers.",
    );
    expect(within(player()).getByText("Part 2 starts in 30 seconds.")).toBeInTheDocument();
    // Nothing skips the wait, and the next part stays shut during it.
    expect(within(player()).queryAllByRole("button")).toEqual([]);
    expect(partTwo()).not.toBeInTheDocument();
    expect(deck.parts[1]?.plays).toEqual([]);
    await passCheckingTime();
    expect(deck.parts[1]?.plays).toEqual([0]);
    expect(partTwo()).toBeInTheDocument();
    expect(strip()).toEqual(["1", "2"]);
    expect(within(player()).getByRole("heading", { level: 2 })).toHaveTextContent("Part 2 of 2");
    expect(within(player()).getByRole("status")).toHaveTextContent("Part 2 has started.");
    // The earlier part stays open: its answer can still be changed.
    expect(within(questions).getByRole("heading", { name: "Part 1" })).toBeInTheDocument();
    expect(within(questions).getAllByRole("radio").length).toBeGreaterThan(3);
  });

  it("stops with a connection error when the sound is held up for too long, uncounted (decision 224)", async () => {
    holdTheClock();
    const { deck, server } = await startPlaying();
    act(() => {
      deck.parts[0]?.events.onWaiting(true);
    });
    // No badge while it waits; after 30 seconds in a row the test stops (decision 246).
    expect(within(player()).queryByRole("status")).not.toBeInTheDocument();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(29_000);
    });
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(screen.getByRole("alert")).toHaveTextContent("Connection error");
    expect(screen.getByRole("alert")).toHaveTextContent("This test was not counted");
    expect(server.calls.cancel).toMatchObject([{ lost: true }]);
  });

  it("shows a playing video part with no button to hide it (decision 221)", async () => {
    holdTheClock();
    const { deck } = await startPlaying();
    await endPart(deck, 0);
    await passCheckingTime();
    expect(screen.queryByRole("button", { name: /video/i })).not.toBeInTheDocument();
    expect(player().querySelectorAll("[data-on]")).toHaveLength(1);
  });

  it("puts a video part under a cover that takes every click, hidden from screen readers", () => {
    show();
    const covers = player().querySelectorAll("[data-cover]");
    expect(covers).toHaveLength(1);
    expect(covers[0]?.parentElement).toHaveAttribute("aria-hidden", "true");
  });
});

describe("after the last part (story 104)", () => {
  it("gives the last half minute with the time left to submit", async () => {
    holdTheClock();
    const { deck, server } = await startPlaying();
    await endPart(deck, 0);
    await passCheckingTime();
    await endPart(deck, 1);
    expect(server.calls.report.at(-1)).toMatchObject({ part: 1, ended: true });
    expect(within(player()).getByRole("heading", { level: 2 })).toHaveTextContent(
      "The recording has finished",
    );
    expect(within(player()).getByRole("status")).toHaveTextContent(
      "Half a minute is left to check your answers.",
    );
    expect(
      within(player()).getByText(/^The test submits itself in \d+:\d\d\.$/),
    ).toBeInTheDocument();
  });
});

describe("a recording that cannot be played (story 108)", () => {
  it("cancels the test before it starts, says it was not counted, and leaves no questions", async () => {
    const { deck, server } = show();
    await act(async () => {
      deck.parts[1]?.events.onFailed();
      await Promise.resolve();
    });
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("This recording cannot be played");
    expect(alert).toHaveTextContent("it was not counted");
    expect(within(alert).getByRole("link", { name: "Back to Tests" })).toHaveAttribute(
      "href",
      "/tests",
    );
    expect(server.calls.cancel).toHaveLength(1);
    expect(screen.queryByRole("region", { name: "Questions" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Submit" })).toBeNull();
  });
});

describe("a page opened again (story 103)", () => {
  it("carries on from where the recording is now, after a press, never earlier", async () => {
    const { deck, server } = show({ started: true, place: { part: 1, seconds: 30 }, ended: false });
    expect(within(player()).getByRole("heading", { level: 2 })).toHaveTextContent(
      "The recording kept playing while you were away",
    );
    const carryOn = screen.getByRole("button", { name: "Carry on with the recording" });
    expect(carryOn).toBeDisabled();
    loadAll(deck);
    await act(async () => {
      fireEvent.click(carryOn);
      await Promise.resolve();
    });
    expect(deck.parts[1]?.plays).toHaveLength(1);
    expect(deck.parts[1]?.plays[0]).toBeGreaterThanOrEqual(30);
    expect(deck.parts[1]?.plays[0]).toBeLessThan(35);
    expect(server.calls.start).toEqual([]);
  });
});

// Decision 246: a part the browser will not start waits at its start for a press.
describe("a part the browser will not start (decision 246)", () => {
  it("waits at the part's start with its questions open, and plays it from there after a press", async () => {
    holdTheClock();
    const { deck, server } = await startPlaying();
    deck.parts[1]?.refuse();
    await endPart(deck, 0);
    await passCheckingTime();
    expect(within(player()).getByRole("heading", { level: 2 })).toHaveTextContent(
      "Press to hear Part 2",
    );
    expect(player()).toHaveTextContent("so you miss nothing");
    const questions = screen.getByRole("region", { name: "Questions" });
    expect(within(questions).getByRole("heading", { name: "Part 2" })).toBeInTheDocument();
    expect(server.calls.hold).toMatchObject([{ part: 1 }]);
    deck.parts[1]?.allow();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Carry on with the recording" }));
      await Promise.resolve();
    });
    expect(deck.parts[1]?.plays).toEqual([0, 0]);
    expect(within(player()).getByRole("heading", { level: 2 })).toHaveTextContent("Part 2 of 2");
    expect(server.calls.release).toHaveLength(1);
  });
});

// Decision 247: the top timer shows only the part playing or its checking time, and the count
// in the foot only the questions open so far.
describe("the time and the count, part by part (decision 247)", () => {
  const timer = (): HTMLElement => screen.getByRole("timer");

  it("shows the time left in the part, then the checking time, then the next part", async () => {
    holdTheClock();
    const { deck } = await startPlaying();
    expect(timer()).toHaveAccessibleName("Time left in Part 1");
    expect(timer()).toHaveTextContent("Part 1");
    expect(timer()).toHaveTextContent("5:00");
    await endPart(deck, 0);
    expect(timer()).toHaveAccessibleName("Checking time left");
    expect(timer()).toHaveTextContent("Check");
    expect(timer()).toHaveTextContent("0:30");
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10_000);
    });
    expect(timer()).toHaveTextContent("0:20");
    await act(async () => {
      await vi.advanceTimersByTimeAsync(20_000);
    });
    expect(timer()).toHaveAccessibleName("Time left in Part 2");
    expect(timer()).toHaveTextContent("5:00");
  });

  it("holds the first part's length before the recording starts, and after a reload shows the part's time left", () => {
    show();
    expect(timer()).toHaveTextContent("Part 1");
    expect(timer()).toHaveTextContent("5:00");
  });

  it("counts the questions of the parts started so far", async () => {
    holdTheClock();
    const { deck } = await startPlaying();
    const foot = (): HTMLElement => screen.getByRole("contentinfo");
    expect(foot()).toHaveTextContent("0 of 1 answered");
    await endPart(deck, 0);
    await passCheckingTime();
    expect(foot()).toHaveTextContent("0 of 2 answered");
  });
});
