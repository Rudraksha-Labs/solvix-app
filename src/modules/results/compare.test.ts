import { attemptNumbers, compareFigures, lastShown, type HistoryFigure } from "./compare";

/**
 * Ticket 35 (story 140; decision 123; spec, Tests, the Tests page and retakes): the comparison of
 * a Result with the one before on the same Test uses the figure both Results show: the Band Score
 * where both show one, else the score; a Writing Express Mock has none. Pure, table-driven.
 */

const score = (right: number, total: number, band: number | null = null): HistoryFigure => ({
  score: { right, total },
  band,
  pending: false,
});
const band = (value: number): HistoryFigure => ({ score: null, band: value, pending: false });
const NONE: HistoryFigure = { score: null, band: null, pending: false };
const PENDING: HistoryFigure = { score: null, band: null, pending: true };

describe("compareFigures", () => {
  it.each([
    {
      name: "better score",
      before: score(3, 5),
      now: score(5, 5),
      expected: {
        trend: "better",
        before: { kind: "score", right: 3, total: 5 },
        now: { kind: "score", right: 5, total: 5 },
      },
    },
    {
      name: "the same score",
      before: score(3, 5),
      now: score(3, 5),
      expected: {
        trend: "same",
        before: { kind: "score", right: 3, total: 5 },
        now: { kind: "score", right: 3, total: 5 },
      },
    },
    {
      name: "a lower score",
      before: score(4, 5),
      now: score(2, 5),
      expected: {
        trend: "lower",
        before: { kind: "score", right: 4, total: 5 },
        now: { kind: "score", right: 2, total: 5 },
      },
    },
    {
      name: "a score out of a different total, by its share",
      before: score(3, 5),
      now: score(3, 6),
      expected: {
        trend: "lower",
        before: { kind: "score", right: 3, total: 5 },
        now: { kind: "score", right: 3, total: 6 },
      },
    },
    {
      name: "a Band Score against a Band Score",
      before: score(28, 40, 6.5),
      now: score(30, 40, 7),
      expected: {
        trend: "better",
        before: { kind: "band", band: 6.5 },
        now: { kind: "band", band: 7 },
      },
    },
    {
      name: "the same band from different scores is the same",
      before: score(27, 40, 6.5),
      now: score(28, 40, 6.5),
      expected: {
        trend: "same",
        before: { kind: "band", band: 6.5 },
        now: { kind: "band", band: 6.5 },
      },
    },
    {
      name: "a score where the earlier Result has no band",
      before: score(20, 40),
      now: score(30, 40, 7),
      expected: {
        trend: "better",
        before: { kind: "score", right: 20, total: 40 },
        now: { kind: "score", right: 30, total: 40 },
      },
    },
    {
      name: "a score where the new Result has no band",
      before: score(30, 40, 7),
      now: score(25, 40),
      expected: {
        trend: "lower",
        before: { kind: "score", right: 30, total: 40 },
        now: { kind: "score", right: 25, total: 40 },
      },
    },
    {
      name: "two Writing bands",
      before: band(6),
      now: band(5.5),
      expected: {
        trend: "lower",
        before: { kind: "band", band: 6 },
        now: { kind: "band", band: 5.5 },
      },
    },
  ])("compares $name", ({ before, now, expected }) => {
    expect(compareFigures(before, now)).toEqual({ state: "compared", ...expected });
  });

  it.each([
    { name: "a Writing Express Mock", before: NONE, now: NONE },
    { name: "a Writing band against a Result without Marking", before: band(6), now: NONE },
    { name: "a Result without Marking against a band", before: NONE, now: band(6) },
  ])("has nothing to compare for $name", ({ before, now }) => {
    expect(compareFigures(before, now)).toEqual({ state: "times-only" });
  });

  it.each([
    { name: "the new Marking", before: band(6), now: PENDING },
    { name: "the earlier Marking", before: PENDING, now: band(6) },
  ])("waits while $name is being prepared", ({ before, now }) => {
    expect(compareFigures(before, now)).toEqual({ state: "pending" });
  });
});

describe("lastShown", () => {
  it.each([
    {
      name: "the band where there is one",
      figure: score(30, 40, 7),
      shown: { kind: "band", band: 7 },
    },
    {
      name: "the score without a band",
      figure: score(3, 5),
      shown: { kind: "score", right: 3, total: 5 },
    },
    { name: "a Writing band", figure: band(6), shown: { kind: "band", band: 6 } },
    { name: "nothing for a Writing Express Mock", figure: NONE, shown: null },
    { name: "nothing while marking", figure: PENDING, shown: null },
  ])("shows $name", ({ figure, shown }) => {
    expect(lastShown(figure)).toEqual(shown);
  });
});

describe("attemptNumbers", () => {
  it("numbers each Attempt within its Test, oldest first, out of how many", () => {
    const numbers = attemptNumbers([
      { attemptId: "a1", testId: "t1" },
      { attemptId: "b1", testId: "t2" },
      { attemptId: "a2", testId: "t1" },
      { attemptId: "a3", testId: "t1" },
    ]);
    expect(numbers.get("a1")).toEqual({ number: 1, of: 3 });
    expect(numbers.get("a2")).toEqual({ number: 2, of: 3 });
    expect(numbers.get("a3")).toEqual({ number: 3, of: 3 });
    expect(numbers.get("b1")).toEqual({ number: 1, of: 1 });
    expect(numbers.get("zz")).toBeUndefined();
  });

  it("is empty without Attempts", () => {
    expect(attemptNumbers([]).size).toBe(0);
  });
});
