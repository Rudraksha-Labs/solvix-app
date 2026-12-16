import { previewStandIns, type PreviewAction, type PreviewSetup } from "./stand-ins";

// Ticket 29 (story 225): the server's part in a preview, played in the browser. Answers are kept
// in memory and sent once on Submit; the clock is the Test's length, and a Listening recording's
// last part brings it forward to the checking time, as the server does for a Student.

const MINUTE = 60_000;

function setup(change: Partial<PreviewSetup> = {}) {
  const clock = { now: 1_000_000 };
  const sent: FormData[] = [];
  const send = vi.fn<PreviewAction>((_previous, data) => {
    sent.push(data);
    return Promise.resolve({ ok: true, data: { ok: false, reason: "not_found" } });
  });
  const standIns = previewStandIns({
    ...{ testId: "t", module: "reading", minutes: 60, listening: null, send },
    now: () => clock.now,
    ...change,
  });
  return { clock, sent, standIns };
}

describe("the preview's stand-ins", () => {
  it("keeps the latest answers, drops cleared ones and sends them once on Submit", async () => {
    const { clock, sent, standIns } = setup();
    const input = (answers: { number: number; value: string }[]) => ({ attemptId: "p", answers });
    await standIns.save(
      input([
        { number: 1, value: "A" },
        { number: 2, value: "B" },
      ]),
    );
    await standIns.save(
      input([
        { number: 2, value: "" },
        { number: 1, value: "C" },
      ]),
    );
    clock.now += 90_400;
    expect(await standIns.submit({ attemptId: "p" })).toEqual({
      ok: true,
      data: { ok: true, attemptId: "preview" },
    });
    expect(sent).toHaveLength(1);
    expect(sent[0]?.get("answers")).toBe(
      JSON.stringify({ module: "reading", answers: [{ number: 1, value: "C" }] }),
    );
    expect(sent[0]?.get("seconds")).toBe("90");
    expect(standIns.answered()).toEqual({ ok: false, reason: "not_found" });
  });

  it("gives the Test's whole length as the clock", async () => {
    const { standIns } = setup();
    expect(standIns.clock).toEqual({ deadline: 1_000_000 + 60 * MINUTE, now: 1_000_000 });
    expect(await standIns.save({ attemptId: "p", answers: [{ number: 1, value: "A" }] })).toEqual({
      ok: true,
      data: { ok: true, deadline: 1_000_000 + 60 * MINUTE, now: 1_000_000 },
    });
  });

  it("starts a recording's clock, then the checking time once the last part ends", async () => {
    const listening = { checkSeconds: 30, parts: 4, seconds: 40 * 60 };
    const { clock, standIns } = setup({ module: "listening", minutes: 40, listening });
    clock.now += MINUTE;
    const started = await standIns.recordingActions.start({ attemptId: "p" });
    expect(started).toEqual({
      ok: true,
      data: { ok: true, deadline: clock.now + 40 * MINUTE, now: clock.now },
    });
    const report = (part: number) =>
      standIns.recordingActions.report({ attemptId: "p", part, seconds: 30, ended: true });
    clock.now += 10 * MINUTE;
    expect(await report(2)).toMatchObject({ data: { deadline: clock.now + 30 * MINUTE } });
    expect(await report(3)).toMatchObject({ data: { deadline: clock.now + MINUTE / 2 } });
  });
});
