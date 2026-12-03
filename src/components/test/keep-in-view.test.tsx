import { keepInView } from "./keep-in-view";

// Ticket 21: on a phone, the gap being typed into stays in view when the keyboard comes up and
// the visible screen gets shorter. Nothing is moved when there is no keyboard to wait for.

function fakeViewport() {
  const viewport = Object.assign(new EventTarget(), { height: 800 });
  return {
    viewport,
    resize: () => viewport.dispatchEvent(new Event("resize")),
  };
}

function field() {
  const element = document.createElement("input");
  const scrollIntoView = vi.fn();
  element.scrollIntoView = scrollIntoView;
  return { element, scrollIntoView };
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("keeping a gap in view while typing", () => {
  it("brings the gap back into view, without a smooth scroll, once the keyboard is up", () => {
    const shown = fakeViewport();
    vi.stubGlobal("visualViewport", shown.viewport);
    const { element, scrollIntoView } = field();
    keepInView(element);
    expect(scrollIntoView).not.toHaveBeenCalled();
    shown.resize();
    expect(scrollIntoView).toHaveBeenCalledWith({ block: "nearest", inline: "nearest" });
    shown.resize();
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
  });

  it("stops waiting for the keyboard after a moment", () => {
    const shown = fakeViewport();
    vi.stubGlobal("visualViewport", shown.viewport);
    const { element, scrollIntoView } = field();
    keepInView(element);
    vi.advanceTimersByTime(1000);
    shown.resize();
    expect(scrollIntoView).not.toHaveBeenCalled();
  });

  it.each([null, undefined, {}])("does nothing with a visualViewport of %j", (none) => {
    vi.stubGlobal("visualViewport", none);
    const { element, scrollIntoView } = field();
    keepInView(element);
    vi.advanceTimersByTime(1000);
    expect(scrollIntoView).not.toHaveBeenCalled();
  });
});
