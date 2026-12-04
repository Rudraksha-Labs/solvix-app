import { attemptSaver, RETRY_MS, SAVE_DELAY_MS, type SaverDeps, type SendOutcome } from "./saver";

/**
 * Ticket 19 (stories 74 and 75): answers are saved as they are given, kept in the browser until
 * the server has them, and sent again after a lost connection.
 */

function memoryStorage(start: Record<string, string> = {}) {
  const items = new Map(Object.entries(start));
  return {
    items,
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => {
      items.set(key, value);
    },
    removeItem: (key: string) => {
      items.delete(key);
    },
  };
}

const KEY = "solvix:attempt:1";
const SAVED: SendOutcome = { kind: "saved", deadline: 5000, now: 1000 };

function setUp(overrides: Partial<SaverDeps> = {}) {
  const spies = {
    storage: memoryStorage(),
    send: vi.fn<SaverDeps["send"]>(() => Promise.resolve(SAVED)),
    onClosed: vi.fn(),
    onClock: vi.fn(),
  };
  const device = { online: true };
  const saver = attemptSaver({
    key: KEY,
    initial: { 1: "A" },
    online: () => device.online,
    ...spies,
    ...overrides,
  });
  return {
    saver,
    ...spies,
    goOffline: () => {
      device.online = false;
    },
    goOnline: () => {
      device.online = true;
    },
  };
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("answering", () => {
  it("shows an answer at once and sends it a moment later, then says Saved", async () => {
    const { saver, send, onClock } = setUp();
    expect(saver.state()).toEqual({ answers: { 1: "A" }, status: "ready" });
    saver.answer(2, "C");
    expect(saver.state().answers).toEqual({ 1: "A", 2: "C" });
    expect(send).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(SAVE_DELAY_MS);
    expect(send).toHaveBeenCalledWith([{ number: 2, value: "C" }]);
    expect(saver.state().status).toBe("saved");
    expect(onClock).toHaveBeenCalledWith(5000, 1000);
  });

  it("sends quick changes together, at most a few times a second", async () => {
    const { saver, send } = setUp();
    saver.answer(2, "A");
    saver.answer(2, "B");
    saver.answer(3, "C");
    await vi.advanceTimersByTimeAsync(SAVE_DELAY_MS);
    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith([
      { number: 2, value: "B" },
      { number: 3, value: "C" },
    ]);
  });

  it("clears a question answered with nothing", async () => {
    const { saver, send } = setUp();
    saver.answer(1, "");
    expect(saver.state().answers).toEqual({});
    await saver.flush();
    expect(send).toHaveBeenCalledWith([{ number: 1, value: "" }]);
  });

  it("notifies who listens, and stops when told", () => {
    const { saver } = setUp();
    const listener = vi.fn();
    const stop = saver.subscribe(listener);
    saver.answer(2, "B");
    expect(listener).toHaveBeenCalled();
    stop();
    listener.mockClear();
    saver.answer(2, "C");
    expect(listener).not.toHaveBeenCalled();
  });
});

describe("a lost connection (story 75)", () => {
  it("keeps answering offline, says so, and sends everything when the connection returns", async () => {
    const { saver, send, storage, goOffline, goOnline } = setUp();
    goOffline();
    saver.answer(2, "B");
    saver.wentOffline();
    await vi.advanceTimersByTimeAsync(SAVE_DELAY_MS);
    expect(send).not.toHaveBeenCalled();
    expect(saver.state().status).toBe("offline");
    expect(storage.items.get(KEY)).toBe(JSON.stringify({ 2: "B" }));
    goOnline();
    expect(await saver.flush()).toBe(true);
    expect(send).toHaveBeenCalledWith([{ number: 2, value: "B" }]);
    expect(storage.items.has(KEY)).toBe(false);
    expect(saver.waiting()).toBe(false);
  });

  it("tries a failed save again, saying so meanwhile", async () => {
    const send = vi
      .fn<SaverDeps["send"]>()
      .mockRejectedValueOnce(new Error("network"))
      .mockResolvedValue(SAVED);
    const { saver } = setUp({ send });
    saver.answer(2, "B");
    await vi.advanceTimersByTimeAsync(SAVE_DELAY_MS);
    expect(saver.state().status).toBe("retrying");
    await vi.advanceTimersByTimeAsync(RETRY_MS);
    expect(send).toHaveBeenCalledTimes(2);
    expect(saver.state().status).toBe("saved");
  });

  it("calls a failed save offline when the device is offline", async () => {
    let online = true;
    const send = vi.fn<SaverDeps["send"]>(() => {
      online = false;
      return Promise.resolve({ kind: "failed" });
    });
    const { saver } = setUp({ send, online: () => online });
    saver.answer(2, "B");
    await vi.advanceTimersByTimeAsync(SAVE_DELAY_MS);
    expect(saver.state().status).toBe("offline");
  });

  it("finds the answers kept on this device after the page was closed", async () => {
    const storage = memoryStorage({ [KEY]: JSON.stringify({ 2: "C", 1: "" }) });
    const { saver, send } = setUp({ storage });
    expect(saver.state().answers).toEqual({ 2: "C" });
    expect(saver.waiting()).toBe(true);
    await saver.flush();
    expect(send).toHaveBeenCalledWith([
      { number: 1, value: "" },
      { number: 2, value: "C" },
    ]);
  });

  it("ignores what was kept when it is not answers", () => {
    for (const kept of ["not json", JSON.stringify({ x: "A" }), JSON.stringify({ 1: 5 })]) {
      const { saver } = setUp({ storage: memoryStorage({ [KEY]: kept }) });
      expect(saver.state().answers).toEqual({ 1: "A" });
      expect(saver.waiting()).toBe(false);
    }
  });

  it("still saves when the browser refuses storage", async () => {
    const storage = {
      getItem: () => {
        throw new Error("refused");
      },
      setItem: () => {
        throw new Error("refused");
      },
      removeItem: () => {
        throw new Error("refused");
      },
    };
    const { saver, send } = setUp({ storage });
    saver.answer(2, "B");
    await saver.flush();
    expect(send).toHaveBeenCalledWith([{ number: 2, value: "B" }]);
  });
});

describe("one save at a time", () => {
  it("sends a change made during a save after it, never losing it", async () => {
    let finish: (outcome: SendOutcome) => void = () => undefined;
    const send = vi
      .fn<SaverDeps["send"]>()
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            finish = resolve;
          }),
      )
      .mockResolvedValue(SAVED);
    const { saver } = setUp({ send });
    saver.answer(2, "A");
    const first = saver.flush();
    saver.answer(2, "B");
    const second = saver.flush();
    await vi.advanceTimersByTimeAsync(0);
    expect(send).toHaveBeenCalledTimes(1);
    finish(SAVED);
    await first;
    expect(await second).toBe(true);
    expect(send).toHaveBeenLastCalledWith([{ number: 2, value: "B" }]);
    expect(saver.waiting()).toBe(false);
  });

  it("stops when the Attempt is over, forgetting what waited", async () => {
    const { saver, onClosed, storage } = setUp({
      send: () => Promise.resolve({ kind: "closed" }),
    });
    saver.answer(2, "B");
    expect(await saver.flush()).toBe(true);
    expect(onClosed).toHaveBeenCalled();
    expect(storage.items.has(KEY)).toBe(false);
  });

  it("drops answers the server will not take, and carries on", async () => {
    const { saver, onClock } = setUp({ send: () => Promise.resolve({ kind: "refused" }) });
    saver.answer(2, "B");
    expect(await saver.flush()).toBe(true);
    expect(saver.waiting()).toBe(false);
    expect(onClock).not.toHaveBeenCalled();
    expect(saver.state().answers).toEqual({ 1: "A", 2: "B" });
  });

  it("has nothing to send when nothing waits", async () => {
    const { saver, send } = setUp();
    expect(await saver.flush()).toBe(true);
    expect(send).not.toHaveBeenCalled();
  });
});

/**
 * Ticket 27 (story 116): a Writing answer is saved whenever typing stops for a moment, and every
 * few seconds while it goes on, so no paragraph is ever lost; its text is far longer than an
 * answer, and is kept in the browser whole.
 */
describe("writing", () => {
  const WRITING = { pauseMs: 1000, mostWaitMs: 4000, longest: 20_000 } as const;

  it("saves when typing stops", async () => {
    const { saver, send } = setUp({ timing: WRITING });
    saver.answer(1, "The chart");
    await vi.advanceTimersByTimeAsync(500);
    saver.answer(1, "The chart shows");
    await vi.advanceTimersByTimeAsync(999);
    expect(send).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(send).toHaveBeenCalledWith([{ number: 1, value: "The chart shows" }]);
  });

  it("saves every few seconds while typing goes on", async () => {
    const { saver, send } = setUp({ timing: WRITING });
    let text = "";
    for (let step = 0; step < 18; step += 1) {
      text += "w ";
      saver.answer(1, text);
      await vi.advanceTimersByTimeAsync(500);
    }
    expect(send.mock.calls.length).toBeGreaterThanOrEqual(2);
    expect(send.mock.calls.length).toBeLessThanOrEqual(3);
    await vi.advanceTimersByTimeAsync(WRITING.pauseMs);
    expect(send).toHaveBeenLastCalledWith([{ number: 1, value: text }]);
  });

  it("keeps a long text in the browser until the server has it, and reads it back", async () => {
    const long = "word ".repeat(2000);
    const storage = memoryStorage();
    const send = vi.fn<SaverDeps["send"]>(() => Promise.resolve({ kind: "failed" }));
    const { saver } = setUp({ timing: WRITING, storage, send });
    saver.answer(1, long);
    await vi.advanceTimersByTimeAsync(WRITING.pauseMs);
    expect(send).toHaveBeenCalled();
    const again = attemptSaver({
      key: KEY,
      initial: {},
      storage,
      send: vi.fn(() => Promise.resolve(SAVED)),
      online: () => true,
      onClosed: vi.fn(),
      onClock: vi.fn(),
      timing: WRITING,
    });
    expect(again.state().answers).toEqual({ 1: long });
  });

  it("drops a kept answer longer than this test takes", () => {
    const storage = memoryStorage({ [KEY]: JSON.stringify({ 1: "x".repeat(201) }) });
    const { saver } = setUp({ storage });
    expect(saver.state().answers).toEqual({ 1: "A" });
  });

  it("drops a text the server will not take as too long", async () => {
    const send = vi.fn<SaverDeps["send"]>(() => Promise.resolve({ kind: "refused" }));
    const { saver } = setUp({ timing: WRITING, send });
    saver.answer(1, "Words");
    await vi.advanceTimersByTimeAsync(WRITING.pauseMs);
    expect(send).toHaveBeenCalledTimes(1);
    expect(saver.waiting()).toBe(false);
  });
});
