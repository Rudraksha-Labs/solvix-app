import { bandBottom, countSteps, halfBands, linear, px, timeDomain } from "./scale";

// Ticket 36 (design system 10.21): the charts are drawn to scale.

describe("the scales of the Progress charts", () => {
  it.each([
    [[0, 10], [0, 100], 5, 50],
    [[4, 9], [292, 18], 9, 18],
    [[4, 9], [292, 18], 4, 292],
    [[3, 3], [0, 100], 3, 50],
  ] as const)("maps %j onto %j: %d is %d", (domain, range, value, expected) => {
    expect(linear(domain, range)(value)).toBeCloseTo(expected);
  });

  it.each([
    [[], 4],
    [[6, 7.5], 4],
    [[3.5, 7], 3],
    [[0], 0],
  ])("the band axis for %j starts at %d", (bands, bottom) => {
    expect(bandBottom(bands)).toBe(bottom);
  });

  it("has every half band from the bottom to 9", () => {
    expect(halfBands(4)).toEqual([4, 4.5, 5, 5.5, 6, 6.5, 7, 7.5, 8, 8.5, 9]);
  });

  it("leaves a day either side of the points", () => {
    const day = 24 * 60 * 60 * 1000;
    expect(timeDomain([day * 10, day * 12])).toEqual([day * 9, day * 13]);
    expect(timeDomain([])).toEqual([0, day]);
  });

  it("counts in whole steps up to at least the least top, and writes tenths", () => {
    expect(countSteps(2, 4)).toEqual([0, 1, 2, 3, 4]);
    expect(countSteps(6, 4)).toHaveLength(7);
    expect(px(12.345)).toBe("12.3");
  });
});
