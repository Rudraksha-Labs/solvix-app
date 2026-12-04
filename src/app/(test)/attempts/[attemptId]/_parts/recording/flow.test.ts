import { allLoaded, flowStep, hasStarted, initialFlow, type Flow, type FlowEvent } from "./flow";

// Ticket 25 (stories 97 to 104 and 108): the steps of a Listening recording on screen.

const NOT_STARTED = { started: false, place: null, ended: false } as const;

function after(flow: Flow, ...events: readonly FlowEvent[]): Flow {
  return events.reduce(flowStep, flow);
}

const twoParts = (): Flow => initialFlow(2, NOT_STARTED);
const loadedBoth = (): Flow =>
  after(twoParts(), { type: "loaded", part: 0 }, { type: "loaded", part: 1 });

describe("before the recording starts", () => {
  it("begins with the sound check, then waits for every part before it may start", () => {
    const flow = twoParts();
    expect(flow).toMatchObject({ phase: "check", part: 0, seconds: 0 });
    const ready = after(flow, { type: "heard" }, { type: "loaded", part: 0 });
    expect(ready.phase).toBe("ready");
    expect(allLoaded(ready)).toBe(false);
    expect(allLoaded(after(ready, { type: "loaded", part: 1 }))).toBe(true);
  });

  it("does not start from the sound check, only once the Student hears the sample", () => {
    expect(after(loadedBoth(), { type: "started" }).phase).toBe("check");
    expect(after(loadedBoth(), { type: "heard" }, { type: "started" }).phase).toBe("playing");
  });

  it("is broken when any part cannot be played, in the sound check or after it", () => {
    expect(after(twoParts(), { type: "failed", part: 1 }).phase).toBe("broken");
    expect(after(twoParts(), { type: "heard" }, { type: "failed", part: 0 }).phase).toBe("broken");
    expect(hasStarted(after(twoParts(), { type: "failed", part: 0 }))).toBe(false);
  });
});

describe("playing (stories 99 to 103)", () => {
  const playing = (): Flow => after(loadedBoth(), { type: "heard" }, { type: "started" });

  it("follows the place in the recording, never going back", () => {
    const flow = after(
      playing(),
      { type: "progress", seconds: 40, duration: 300 },
      { type: "progress", seconds: 12, duration: 300 },
    );
    expect(flow).toMatchObject({ seconds: 40, duration: 300 });
  });

  it("plays the parts in order, then the checking time follows the last", () => {
    const second = after(playing(), { type: "ended", part: 0 });
    expect(second).toMatchObject({ phase: "playing", part: 1, seconds: 0, duration: null });
    expect(after(second, { type: "ended", part: 0 }).part).toBe(1);
    expect(after(second, { type: "ended", part: 1 }).phase).toBe("checking");
  });

  it("waits out a lost connection without stopping, and never cancels once started", () => {
    const waiting = after(playing(), { type: "failed", part: 0 });
    expect(waiting).toMatchObject({ phase: "playing", waiting: true });
    expect(after(waiting, { type: "waiting", waiting: false }).waiting).toBe(false);
  });

  it("asks for a press when the browser will not play the next part by itself", () => {
    const blocked = after(playing(), { type: "blocked" });
    expect(blocked.phase).toBe("resume");
    expect(after(blocked, { type: "started" }).phase).toBe("playing");
  });
});

describe("a page opened again (story 103)", () => {
  it("carries on from the server's place after a press", () => {
    const flow = initialFlow(4, { started: true, place: { part: 2, seconds: 61.5 }, ended: false });
    expect(flow).toMatchObject({ phase: "resume", part: 2, seconds: 61.5 });
    expect(hasStarted(flow)).toBe(true);
    expect(after(flow, { type: "failed", part: 2 }).phase).toBe("resume");
  });

  it("goes straight to the checking time when the recording had ended", () => {
    const flow = initialFlow(1, { started: true, place: { part: 0, seconds: 90 }, ended: true });
    expect(flow.phase).toBe("checking");
    expect(after(flow, { type: "progress", seconds: 1, duration: 2 }).seconds).toBe(90);
  });

  it("never names a part the Test does not have", () => {
    expect(
      initialFlow(1, { started: true, place: { part: 5, seconds: 3 }, ended: false }).part,
    ).toBe(0);
  });
});
