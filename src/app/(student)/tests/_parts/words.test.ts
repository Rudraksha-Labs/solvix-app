import { figureWords, scoreLine, showAllTitle, takenWords } from "./words";

// Ticket 24 (story 64) and decision 186: the Tests page's words.

describe("the Tests page's words", () => {
  it.each([
    ["reading", "express", "Reading Express Mocks"],
    ["writing", "module", "Writing Module Mocks"],
  ] as const)("the Show all pop-up of %s %s is %s", (module, kind, words) => {
    expect(showAllTitle(module, kind)).toBe(words);
  });

  it.each([
    [1, "Taken"],
    [2, "Taken 2 times"],
    [5, "Taken 5 times"],
  ])("taken %i", (times, words) => {
    expect(takenWords(times)).toBe(words);
  });

  it("shows the figure the Result shows, a Band Score always as an estimate (DS-7)", () => {
    expect(figureWords({ right: 4, total: 5, band: null })).toBe("4 of 5");
    expect(figureWords({ right: 30, total: 40, band: 7 })).toBe("est. band 7.0");
  });

  it("has a last score, the best when taken more than once, and nothing for a Writing Express Mock", () => {
    const four = { right: 4, total: 5, band: null };
    expect(scoreLine({ times: 1, last: four, best: null })).toEqual({ last: "4 of 5", best: null });
    expect(scoreLine({ times: 2, last: four, best: { ...four, right: 5 } })).toEqual({
      last: "4 of 5",
      best: "5 of 5",
    });
    expect(scoreLine({ times: 2, last: null, best: null })).toBeNull();
  });
});
