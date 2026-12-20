import { isUpOrDown, swipeTo } from "./swipe";

describe("swipeTo", () => {
  it("moves on when the finger goes 60 px left", () => {
    expect(swipeTo(1, 4, { dx: -60, dy: 0, ms: 300 })).toBe(2);
  });

  it("moves back when the finger goes 60 px right", () => {
    expect(swipeTo(1, 4, { dx: 60, dy: 0, ms: 300 })).toBe(0);
  });

  it("moves on at exactly 40 px", () => {
    expect(swipeTo(0, 4, { dx: -40, dy: 0, ms: 400 })).toBe(1);
  });

  it("stays when the finger goes 25 px slowly", () => {
    expect(swipeTo(1, 4, { dx: -25, dy: 0, ms: 400 })).toBe(1);
  });

  it("moves on for a short fast flick", () => {
    expect(swipeTo(0, 4, { dx: -20, dy: 0, ms: 30 })).toBe(1);
  });

  it("does not go before the first method", () => {
    expect(swipeTo(0, 4, { dx: 60, dy: 0, ms: 300 })).toBe(0);
  });

  it("does not wrap round after the last method", () => {
    expect(swipeTo(3, 4, { dx: -60, dy: 0, ms: 300 })).toBe(3);
  });

  it("ignores an up-or-down movement", () => {
    expect(swipeTo(1, 4, { dx: -50, dy: 120, ms: 200 })).toBe(1);
  });

  it("stays when the finger does not move sideways", () => {
    expect(swipeTo(1, 4, { dx: 0, dy: 0, ms: 0 })).toBe(1);
  });

  it("stays at 0 when there is only one method", () => {
    expect(swipeTo(0, 1, { dx: -60, dy: 0, ms: 300 })).toBe(0);
    expect(swipeTo(0, 1, { dx: 60, dy: 0, ms: 300 })).toBe(0);
  });
});

describe("isUpOrDown", () => {
  it("is true when the movement is mostly up or down and over 8 px", () => {
    expect(isUpOrDown(-50, 120)).toBe(true);
    expect(isUpOrDown(2, -9)).toBe(true);
  });

  it("is false for a sideways or small movement", () => {
    expect(isUpOrDown(-60, 10)).toBe(false);
    expect(isUpOrDown(1, 8)).toBe(false);
  });
});
