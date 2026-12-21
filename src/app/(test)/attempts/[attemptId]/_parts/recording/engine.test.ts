// @vitest-environment jsdom
import type { ListeningSheet, RecordingState } from "@/modules/attempts";

import { fakeDeck, fakeRecordingActions, LISTENING_SHEET } from "@tests/support/listening";
import { checkLeft } from "@/lib/forms/recording-place";

import { recordingEngine, REPORT_EVERY_TICKS, TICK_MS } from "./engine";

// Ticket 25 (stories 97 to 104 and 108): the recording drives the players and tells the server
// when it starts, where it is every few seconds and when the last part ends; it takes back the
// server's clock; a recording that cannot be played before it ever starts cancels the Attempt.

const NOT_STARTED: RecordingState = { started: false, place: null, ended: false };

function engineWith(sheet: ListeningSheet = LISTENING_SHEET, initial = NOT_STARTED) {
  const told: { clocks: unknown[]; closed: () => void } = { clocks: [], closed: vi.fn() };
  const fakes = { deck: fakeDeck(), actions: fakeRecordingActions() };
  const engine = recordingEngine({
    attemptId: "a-1",
    sheet,
    initial,
    deck: fakes.deck.deck,
    ports: {
      actions: fakes.actions.actions,
      onClock: (clock) => told.clocks.push(clock),
      onClosed: told.closed,
    },
  });
  return { ...fakes, ...told, engine, detach: engine.attach(sheet.parts.map(() => null)) };
}

const TIMERS = ["setInterval", "clearInterval", "setTimeout", "clearTimeout"] as const;

const settle = (): Promise<void> => vi.advanceTimersByTimeAsync(0).then(() => undefined);

beforeEach(() => {
  vi.useFakeTimers({ toFake: [...TIMERS] });
});
afterEach(() => {
  vi.useRealTimers();
});

async function playing() {
  const made = engineWith();
  made.engine.heard();
  made.deck.parts.forEach((part) => {
    part.events.onReady();
  });
  await made.engine.start();
  return made;
}

describe("starting (stories 97 and 98)", () => {
  it("plays the sample at the loudest, and starts only when every part can play", async () => {
    const { deck, engine, actions } = engineWith();
    engine.playSample();
    expect(deck.samples).toEqual([100]);
    expect(engine.view().sampled).toBe(true);
    engine.heard();
    deck.parts[0]?.events.onReady();
    await engine.start();
    expect(actions.calls.start).toHaveLength(0);
    expect(deck.parts.every((part) => part.volumes.at(-1) === 100)).toBe(true);
  });

  it("shows the questions at the press and starts the server's timer only once the sound plays", async () => {
    const made = engineWith();
    made.engine.heard();
    made.deck.parts.forEach((part) => {
      part.events.onReady();
    });
    const pressed = made.engine.start();
    // The press is in, the sound is not heard yet: the questions show, no timer runs.
    expect(made.engine.view()).toMatchObject({ flow: { phase: "playing" }, timed: false });
    expect(made.actions.calls.start).toEqual([]);
    await pressed;
    expect(made.actions.calls.start).toEqual([{ attemptId: "a-1" }]);
    expect(made.engine.view().timed).toBe(true);
  });

  it("starts the first part from its beginning and the server's timer with it", async () => {
    const { deck, actions, clocks, engine } = await playing();
    await vi.advanceTimersByTimeAsync(0);
    expect(deck.parts[0]?.plays).toEqual([0]);
    expect(actions.calls.start).toEqual([{ attemptId: "a-1" }]);
    expect(clocks).toEqual([{ deadline: 2000, now: 1000 }]);
    expect(engine.view().flow.phase).toBe("playing");
  });

  it("asks the server again when it was not reached", async () => {
    const made = engineWith();
    made.actions.failNext("start");
    made.engine.heard();
    made.deck.parts.forEach((part) => {
      part.events.onReady();
    });
    await made.engine.start();
    await vi.advanceTimersByTimeAsync(3000);
    expect(made.actions.calls.start).toHaveLength(2);
    expect(made.clocks).toHaveLength(1);
  });
});

describe("playing (stories 101 to 104)", () => {
  it("reports the place every few seconds and follows it on screen", async () => {
    const { deck, actions, engine } = await playing();
    deck.parts[0]?.at(12.5, 300);
    await vi.advanceTimersByTimeAsync(TICK_MS * REPORT_EVERY_TICKS);
    expect(engine.view().flow).toMatchObject({ seconds: 12.5, duration: 300 });
    expect(actions.calls.report).toEqual([
      { attemptId: "a-1", part: 0, seconds: 12.5, ended: false },
    ]);
  });

  it("gives 30 seconds after a part, then plays the next by itself, and tells the server when the last ends (decision 215)", async () => {
    vi.useFakeTimers({ toFake: [...TIMERS, "Date"] });
    const { deck, actions, clocks, engine } = await playing();
    deck.parts[0]?.at(300, 300);
    deck.parts[0]?.events.onEnded();
    await settle();
    expect(engine.view().flow).toMatchObject({ phase: "checking", part: 0, seconds: 300 });
    expect(deck.parts[1]?.plays).toEqual([]);
    expect(actions.calls.report.at(-1)).toEqual({
      attemptId: "a-1",
      part: 0,
      seconds: 300,
      ended: false,
    });
    await vi.advanceTimersByTimeAsync(29_000);
    const waiting = engine.view().flow;
    expect(waiting.phase).toBe("checking");
    expect(checkLeft(waiting.lengths, waiting)).toBe(1);
    expect(deck.parts[1]?.plays).toEqual([]);
    await vi.advanceTimersByTimeAsync(1000);
    expect(deck.parts[1]?.plays).toEqual([0]);
    expect(engine.view().flow).toMatchObject({ phase: "playing", part: 1, seconds: 0 });
    expect(actions.calls.report.at(-1)).toEqual({
      attemptId: "a-1",
      part: 1,
      seconds: 0,
      ended: false,
    });
    deck.parts[1]?.at(300, 300);
    deck.parts[1]?.events.onEnded();
    await settle();
    expect(engine.view().flow).toMatchObject({ phase: "checking", part: 1 });
    expect(actions.calls.report.at(-1)).toEqual({
      attemptId: "a-1",
      part: 1,
      seconds: 300,
      ended: true,
    });
    expect(clocks.length).toBeGreaterThanOrEqual(3);
    // After the last checking time nothing more plays.
    await vi.advanceTimersByTimeAsync(40_000);
    expect(deck.parts.map((part) => part.plays.length)).toEqual([1, 1]);
  });

  it("stops the test after 30 seconds in a row with no sound, not before (decision 246)", async () => {
    const { deck, actions, engine } = await playing();
    deck.parts[0]?.events.onWaiting(true);
    await vi.advanceTimersByTimeAsync(TICK_MS * 29);
    expect(engine.view().flow.phase).toBe("playing");
    await vi.advanceTimersByTimeAsync(TICK_MS);
    expect(engine.view().flow).toMatchObject({ phase: "broken", lost: true });
    await settle();
    expect(actions.calls.cancel).toEqual([{ attemptId: "a-1", lost: true }]);
  });

  it("shows a held-up connection, and goes to the Result when the server says the time is up", async () => {
    const { deck, actions, closed, engine } = await playing();
    deck.parts[0]?.events.onWaiting(true);
    expect(engine.view().flow.waiting).toBe(true);
    actions.closeNext();
    await vi.advanceTimersByTimeAsync(TICK_MS * REPORT_EVERY_TICKS);
    expect(closed).toHaveBeenCalledOnce();
  });

  it("stops reporting once the page is gone", async () => {
    const { actions, detach, deck } = await playing();
    detach();
    await vi.advanceTimersByTimeAsync(TICK_MS * REPORT_EVERY_TICKS * 2);
    expect(actions.calls.report).toEqual([]);
    expect(deck.parts.every((part) => part.destroyed)).toBe(true);
  });
});

// Decision 246: a part the browser will not start by itself waits at its start for a press, and
// the Student loses nothing; the server's clock waits with it, for a minute at most.
describe("a held part (decision 246)", () => {
  async function heldAtSecond() {
    vi.useFakeTimers({ toFake: [...TIMERS, "Date"] });
    const made = await playing();
    made.deck.parts[1]?.refuse();
    made.deck.parts[0]?.events.onEnded();
    await vi.advanceTimersByTimeAsync(30_000);
    return made;
  }

  it("waits at the part's start, with its questions open, and tells the server", async () => {
    const { actions, engine } = await heldAtSecond();
    expect(engine.view().flow).toMatchObject({ phase: "held", part: 1, seconds: 0 });
    expect(actions.calls.hold).toEqual([{ attemptId: "a-1", part: 1 }]);
    // The wait is not lost sound: the test does not stop.
    await vi.advanceTimersByTimeAsync(45_000);
    expect(engine.view().flow.phase).toBe("held");
    expect(actions.calls.cancel).toEqual([]);
  });

  it("plays the part from its start after the press, and the server moves its clock on", async () => {
    const { actions, deck, engine, clocks } = await heldAtSecond();
    await vi.advanceTimersByTimeAsync(20_000);
    deck.parts[1]?.allow();
    await engine.start();
    await settle();
    expect(deck.parts[1]?.plays).toEqual([0, 0]);
    expect(engine.view().flow).toMatchObject({ phase: "playing", part: 1, seconds: 0 });
    expect(actions.calls.release).toEqual([{ attemptId: "a-1" }]);
    expect(clocks.length).toBeGreaterThanOrEqual(2);
  });

  it("stays held when the press does not start it either", async () => {
    const { deck, engine } = await heldAtSecond();
    await engine.start();
    expect(deck.parts[1]?.plays).toEqual([0, 0]);
    expect(engine.view().flow.phase).toBe("held");
  });

  it("goes on by the clock after a minute of waiting: the rest is lost (decision 209)", async () => {
    const { deck, engine } = await heldAtSecond();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(engine.view().flow).toMatchObject({ phase: "resume", part: 1 });
    await vi.advanceTimersByTimeAsync(10_000);
    deck.parts[1]?.allow();
    await engine.start();
    expect(deck.parts[1]?.plays[1]).toBeGreaterThanOrEqual(9);
    expect(deck.parts[1]?.plays[1]).toBeLessThanOrEqual(11);
  });

  it("holds the first part at the press, and starts the timer only when it plays", async () => {
    vi.useFakeTimers({ toFake: [...TIMERS, "Date"] });
    const made = engineWith();
    made.engine.heard();
    made.deck.parts.forEach((part) => {
      part.events.onReady();
    });
    made.deck.parts[0]?.refuse();
    await made.engine.start();
    expect(made.engine.view()).toMatchObject({ flow: { phase: "held", part: 0 }, timed: false });
    expect(made.actions.calls.start).toEqual([]);
    expect(made.actions.calls.hold).toEqual([]);
    // No timer runs yet, so the wait has no end: it is as before the press.
    await vi.advanceTimersByTimeAsync(120_000);
    expect(made.engine.view().flow.phase).toBe("held");
    made.deck.parts[0]?.allow();
    await made.engine.start();
    expect(made.engine.view()).toMatchObject({ flow: { phase: "playing" }, timed: true });
    expect(made.actions.calls.start).toEqual([{ attemptId: "a-1" }]);
  });
});

describe("a page opened again (story 103)", () => {
  it("carries on from the place the server kept, after a press, without starting again", async () => {
    const { deck, actions, engine } = engineWith(LISTENING_SHEET, {
      started: true,
      place: { part: 1, seconds: 30 },
      ended: false,
    });
    await engine.start();
    expect(deck.parts[1]?.plays[0]).toBeCloseTo(30, 0);
    expect(engine.view().flow.phase).toBe("playing");
    expect(actions.calls.start).toEqual([]);
    // A part held when the page closed is let go: the server's clock goes on (decision 246).
    expect(actions.calls.release).toEqual([{ attemptId: "a-1" }]);
  });

  it("counts the wait before the press: the recording went on, into the next part or to its end (decision 209)", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      const kept = { started: true, place: { part: 0, seconds: 290 }, ended: false };
      const later = engineWith(LISTENING_SHEET, kept);
      // 20 seconds on, Part 1 has ended and its checking time is running: nothing plays yet.
      const checking = engineWith(LISTENING_SHEET, kept);
      vi.setSystemTime(Date.now() + 20_000);
      await checking.engine.start();
      expect(checking.engine.view().flow).toMatchObject({ phase: "checking", part: 0 });
      expect(checking.deck.parts.flatMap((part) => part.plays)).toEqual([]);
      expect(checking.actions.calls.report.at(-1)).toMatchObject({ part: 0, ended: false });

      // 70 seconds on: 10 of Part 1, its 30 of checking time, then 30 of Part 2.
      vi.setSystemTime(Date.now() + 50_000);
      await later.engine.start();
      expect(later.deck.parts[0]?.plays).toEqual([]);
      expect(later.deck.parts[1]?.plays[0]).toBeCloseTo(30, 0);
      expect(later.engine.view().flow).toMatchObject({ phase: "playing", part: 1 });

      const gone = engineWith(LISTENING_SHEET, kept);
      vi.setSystemTime(Date.now() + 3_600_000);
      await gone.engine.start();
      expect(gone.engine.view().flow.phase).toBe("checking");
      expect(gone.deck.parts.flatMap((part) => part.plays)).toEqual([]);
      expect(gone.actions.calls.report.at(-1)).toMatchObject({ ended: true });
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("a recording that cannot be played (story 108)", () => {
  it("cancels the Attempt when a part fails before the recording starts", async () => {
    const { deck, actions, engine } = engineWith();
    deck.parts[1]?.events.onFailed();
    expect(engine.view().flow.phase).toBe("broken");
    expect(engine.view().cancel).toBe("cancelling");
    await settle();
    expect(actions.calls.cancel).toEqual([{ attemptId: "a-1", lost: false }]);
    expect(engine.view().cancel).toBe("done");
  });

  it("says so when the cancel was not heard, and can try again", async () => {
    const { deck, actions, engine } = engineWith();
    actions.failNext("cancel");
    deck.parts[0]?.events.onFailed();
    await settle();
    expect(engine.view().cancel).toBe("failed");
    engine.retryCancel();
    await settle();
    expect(engine.view().cancel).toBe("done");
    expect(actions.calls.cancel).toHaveLength(2);
  });

  it("never cancels once the recording has started", async () => {
    const { deck, actions, engine } = await playing();
    deck.parts[0]?.events.onFailed();
    expect(engine.view().flow).toMatchObject({ phase: "playing", waiting: true });
    expect(actions.calls.cancel).toEqual([]);
  });
});
