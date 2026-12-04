import { render } from "@testing-library/react";
import { createRef } from "react";

import { Confetti } from "./confetti";
import { CONFETTI_MS } from "./reveal";

// Ticket 23 (design system 11.1 and 11.2): confetti on a canvas that takes no input and removes
// itself; never with less motion (11.7).

const drawn = { rects: 0 };
const context = {
  clearRect: vi.fn(),
  save: vi.fn(),
  restore: vi.fn(),
  translate: vi.fn(),
  rotate: vi.fn(),
  fillRect: vi.fn(() => {
    drawn.rects += 1;
  }),
  fillStyle: "",
};

let frames: FrameRequestCallback[] = [];

function lessMotion(less: boolean): void {
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query: string) => ({ matches: query.includes("reduce") ? less : false })),
  );
}

function throwFrom(): HTMLDivElement {
  const from = createRef<HTMLDivElement>();
  render(
    <>
      <div ref={from} />
      <Confetti from={from} size="small" delay={100} />
    </>,
  );
  if (from.current === null) throw new Error("no element");
  return from.current;
}

beforeEach(() => {
  vi.useFakeTimers();
  frames = [];
  drawn.rects = 0;
  Object.defineProperty(HTMLCanvasElement.prototype, "getContext", {
    configurable: true,
    value(this: HTMLCanvasElement) {
      return { ...context, canvas: this };
    },
  });
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
    frames.push(callback);
    return frames.length;
  });
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

const ORIGINAL = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, "getContext");

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  if (ORIGINAL !== undefined)
    Object.defineProperty(HTMLCanvasElement.prototype, "getContext", ORIGINAL);
});

describe("confetti", () => {
  it("flies after its delay, takes no input, and removes itself when the time is up", () => {
    lessMotion(false);
    throwFrom();
    expect(document.querySelector("canvas")).toBeNull();
    vi.advanceTimersByTime(100);
    const canvas = document.querySelector("canvas");
    expect(canvas).not.toBeNull();
    expect(canvas).toHaveAttribute("aria-hidden", "true");
    const start = performance.now();
    frames.shift()?.(start + 16);
    expect(drawn.rects).toBeGreaterThan(0);
    frames.shift()?.(start + CONFETTI_MS + 16);
    expect(document.querySelector("canvas")).toBeNull();
  });

  it("never flies with less motion", () => {
    lessMotion(true);
    throwFrom();
    vi.advanceTimersByTime(1000);
    expect(document.querySelector("canvas")).toBeNull();
  });

  it("stops and removes its canvas when the page goes", () => {
    lessMotion(false);
    const from = createRef<HTMLDivElement>();
    const { unmount } = render(
      <>
        <div ref={from} />
        <Confetti from={from} size="big" delay={0} />
      </>,
    );
    vi.advanceTimersByTime(0);
    expect(document.querySelector("canvas")).not.toBeNull();
    unmount();
    expect(document.querySelector("canvas")).toBeNull();
  });
});
