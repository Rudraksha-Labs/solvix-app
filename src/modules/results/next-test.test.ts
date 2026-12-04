import { nextTest, takenFrom, type Figure, type ScoredResult } from "./index";

/**
 * Ticket 24 (stories 61, 64 and 65; decision 110): the Test to offer next, and the "Taken"
 * counts and scores from a Student's Results. Pure, so table-driven.
 */

const t = (id: string) => ({ id });

describe("choosing the next Test (decision 110)", () => {
  it.each([
    { name: "no Tests", tests: [], taken: [], next: null },
    { name: "nothing taken: the first", tests: ["a", "b", "c"], taken: [], next: "a" },
    { name: "the first not taken", tests: ["a", "b", "c"], taken: ["a"], next: "b" },
    { name: "skips any taken", tests: ["a", "b", "c"], taken: ["a", "b"], next: "c" },
    { name: "a gap in the middle", tests: ["a", "b", "c"], taken: ["a", "c"], next: "b" },
    { name: "all taken: the first again", tests: ["a", "b"], taken: ["b", "a"], next: "a" },
    { name: "taken Tests not listed", tests: ["a"], taken: ["z"], next: "a" },
  ])("$name", ({ tests, taken, next }) => {
    expect(nextTest(tests.map(t), new Set(taken))?.id ?? null).toBe(next);
  });
});

const score = (right: number, total: number, band: number | null = null): Figure => ({
  right,
  total,
  band,
});
const r = (testId: string, figure: Figure | null): ScoredResult => ({ testId, figure });

describe("the Taken badges from a Student's Results, newest first (decisions 122 and 123)", () => {
  it.each([
    { name: "none taken", results: [], taken: {} },
    {
      name: "once: the last score, no best",
      results: [r("a", score(4, 5))],
      taken: { a: { times: 1, last: score(4, 5), best: null } },
    },
    {
      name: "twice: the last is the newest, the best the highest",
      results: [r("a", score(3, 5)), r("a", score(5, 5))],
      taken: { a: { times: 2, last: score(3, 5), best: score(5, 5) } },
    },
    {
      name: "a better newest is both last and best",
      results: [r("a", score(28, 40, 6.5)), r("a", score(20, 40, 5.5)), r("a", score(10, 40, 4))],
      taken: { a: { times: 3, last: score(28, 40, 6.5), best: score(28, 40, 6.5) } },
    },
    {
      name: "a tie keeps the newer",
      results: [r("a", score(3, 5, null)), r("a", score(3, 5, 9))],
      taken: { a: { times: 2, last: score(3, 5), best: score(3, 5) } },
    },
    {
      name: "a Writing Express Mock has no score: only Taken",
      results: [r("w", null), r("w", null)],
      taken: { w: { times: 2, last: null, best: null } },
    },
    {
      name: "each Test counted on its own",
      results: [r("a", score(1, 5)), r("b", score(2, 5)), r("a", score(2, 5))],
      taken: {
        a: { times: 2, last: score(1, 5), best: score(2, 5) },
        b: { times: 1, last: score(2, 5), best: null },
      },
    },
  ])("$name", ({ results, taken }) => {
    expect(Object.fromEntries(takenFrom(results))).toEqual(taken);
  });
});
