import { NO_FILTER } from "@/lib/forms/progress";

import {
  applyFilter,
  bandPoints,
  criteriaBands,
  halfBand,
  nextSteps,
  overallOf,
  scorePoints,
  standingRows,
  totalsOf,
  typeRows,
  weekCounts,
  type ProgressItem,
} from "./index";

/** Ticket 36 (stories 141 to 149): the Progress page's figures, table-driven. Pure. */

const NOW = new Date("2026-12-10T06:00:00Z");
const DAY = 24 * 60 * 60 * 1000;
const daysAgo = (days: number, minutes = 0): Date =>
  new Date(NOW.getTime() - days * DAY + minutes * 60_000);

let counter = 0;
function item(overrides: Partial<ProgressItem> & { readonly days?: number }): ProgressItem {
  counter += 1;
  const { days = 0, ...rest } = overrides;
  return {
    ...{ attemptId: `a-${String(counter)}`, testId: "t-1", title: "Market towns" },
    ...{ module: "reading", kind: "module", startedAt: daysAgo(days, -60) },
    ...{ submittedAt: daysAgo(days), figure: { right: 30, total: 40 }, band: 7 },
    ...{ byType: [], criteria: null },
    ...rest,
  };
}

describe("rounding to a half band, as IELTS does", () => {
  it.each([
    [6, 6],
    [6.125, 6],
    [6.25, 6.5],
    [6.5, 6.5],
    [6.74, 6.5],
    [6.75, 7],
    [8.9, 9],
  ])("%d is %d", (value, band) => {
    expect(halfBand(value)).toBe(band);
  });
});

describe("the filters", () => {
  const items = [
    item({ module: "writing", days: 1, figure: null }),
    item({ kind: "express", days: 5 }),
    item({ module: "listening", days: 20 }),
    item({ days: 40 }),
  ];
  const titles = (list: readonly ProgressItem[]) => list.map((one) => one.attemptId);

  it.each([
    ["nothing set", NO_FILTER, 4],
    ["a Module", { ...NO_FILTER, module: "reading" as const }, 2],
    ["a kind", { ...NO_FILTER, kind: "module" as const }, 3],
    ["the last 7 days", { ...NO_FILTER, period: "7" as const }, 2],
    ["the last 30 days", { ...NO_FILTER, period: "30" as const }, 3],
    [
      "all three",
      { module: "reading" as const, kind: "express" as const, period: "7" as const },
      1,
    ],
    [
      "a Module with nothing",
      { ...NO_FILTER, module: "listening" as const, period: "7" as const },
      0,
    ],
  ])("%s lets through %d", (_, filter, count) => {
    expect(titles(applyFilter(items, filter, NOW))).toHaveLength(count);
  });
});

describe("bands over time and where each Module stands", () => {
  const items = [
    item({ module: "writing", band: 6, days: 1, figure: null }),
    item({ kind: "express", band: null, days: 2 }),
    item({ band: 7, days: 3 }),
    item({ module: "listening", band: 6.5, days: 4 }),
    item({ band: null, days: 5 }),
    item({ band: 6, days: 10 }),
  ];

  it("has one point for each Module Mock with a band, oldest first", () => {
    expect(bandPoints(items).map((point) => [point.module, point.band])).toEqual([
      ["reading", 6],
      ["listening", 6.5],
      ["reading", 7],
      ["writing", 6],
    ]);
  });

  it("gives each Module its first and newest band, in the Modules' order", () => {
    expect(standingRows(bandPoints(items))).toEqual([
      { module: "reading", start: 6, now: 7, mocks: 2 },
      { module: "listening", start: 6.5, now: 6.5, mocks: 1 },
      { module: "writing", start: 6, now: 6, mocks: 1 },
    ]);
  });

  it.each([
    [[], null],
    [[7], 7],
    [[7, 6.5], 7],
    [[7, 6.5, 6], 6.5],
    [[6, 6, 6.5], 6],
    [[7.5, 7.5, 6], 7],
  ])("the overall estimate from %j is %s", (bands, overall) => {
    const rows = bands.map((now, index) => ({
      module: (["reading", "listening", "writing"] as const)[index] ?? "reading",
      ...{ start: now, now, mocks: 1 },
    }));
    expect(overallOf(rows)?.band ?? null).toBe(overall);
  });
});

describe("Question Types and Criteria", () => {
  it("adds each Question Type up across Results, weakest first, the most asked first on a tie", () => {
    const rows = typeRows([
      item({
        byType: [
          { type: "multiple_choice", right: 3, total: 4 },
          { type: "true_false_not_given", right: 1, total: 4 },
        ],
      }),
      item({ byType: [{ type: "multiple_choice", right: 5, total: 6 }] }),
      item({ module: "listening", byType: [{ type: "multiple_choice", right: 4, total: 8 }] }),
      item({ module: "listening", byType: [{ type: "summary_completion", right: 1, total: 2 }] }),
    ]);
    expect(rows.map((row) => [row.module, row.type, row.right, row.total])).toEqual([
      ["reading", "true_false_not_given", 1, 4],
      ["listening", "multiple_choice", 4, 8],
      ["listening", "summary_completion", 1, 2],
      ["reading", "multiple_choice", 8, 10],
    ]);
  });

  it.each([
    ["no marked Writing", [null, null], null],
    ["one", [[6, 6.5, 5.5, 5]], [6, 6.5, 5.5, 5]],
    [
      "two, averaged and rounded",
      [
        [6, 6.5, 5.5, 5],
        [6.5, 7, 6, 5],
      ],
      [6.5, 7, 6, 5],
    ],
  ])("the Criteria with %s", (_, criteria, bands) => {
    const items = criteria.map((each) => item({ module: "writing", criteria: each }));
    expect(criteriaBands(items)).toEqual(bands);
  });
});

describe("totals and Express Mock scores", () => {
  const items = [
    item({ kind: "express", figure: { right: 5, total: 5 }, band: null, days: 0 }),
    item({ module: "writing", kind: "express", figure: null, band: null, days: 0 }),
    item({ band: 7.5, days: 2 }),
    item({ kind: "express", figure: { right: 3, total: 5 }, band: null, days: 9 }),
  ];

  it("counts every Result, the minutes in tests, the days practised and the best band", () => {
    expect(totalsOf(items)).toEqual({
      ...{ tests: 4, express: 3, module: 1, minutes: 240, days: 3 },
      ...{ best: { band: 7.5, module: "reading" }, allRight: 1 },
    });
    expect(totalsOf([])).toEqual({
      ...{ tests: 0, express: 0, module: 0, minutes: 0, days: 0, best: null, allRight: 0 },
    });
  });

  it("lists every Express Mock oldest first, a Writing one without a score", () => {
    expect(scorePoints(items).map((point) => [point.module, point.figure])).toEqual([
      ["reading", { right: 3, total: 5 }],
      ["writing", null],
      ["reading", { right: 5, total: 5 }],
    ]);
  });
});

describe("tests done each week", () => {
  // 10 December 2026 is a Thursday: its week starts on Monday 7 December.
  it("counts each kind by the week it was submitted in, Monday first, in Nepal time", () => {
    const items = [
      item({ kind: "express", submittedAt: new Date("2026-12-07T00:10:00Z") }),
      item({ submittedAt: new Date("2026-12-06T18:20:00Z") }), // Monday 00:05 in Kathmandu
      item({ submittedAt: new Date("2026-12-06T18:10:00Z") }), // Sunday 23:55 in Kathmandu
      item({ kind: "express", submittedAt: new Date("2026-11-24T10:00:00Z") }),
    ];
    expect(weekCounts(items, null, NOW)).toEqual([
      { start: "2026-11-23", express: 1, module: 0 },
      { start: "2026-11-30", express: 0, module: 1 },
      { start: "2026-12-07", express: 1, module: 1 },
    ]);
  });

  it.each([
    ["no Results and all time", null, 0],
    ["no Results in the last 7 days", daysAgo(7), 2],
    ["the last 30 days", daysAgo(30), 5],
  ])("with %s, has %d weeks", (_, from, weeks) => {
    expect(weekCounts([], from, NOW)).toHaveLength(weeks);
  });
});

describe("what to do next", () => {
  const standing = [
    { module: "reading" as const, start: 6, now: 7, mocks: 3 },
    { module: "writing" as const, start: 5.5, now: 6, mocks: 2 },
  ];
  const types = [
    { module: "reading" as const, type: "matching_headings" as const, right: 2, total: 6 },
  ];

  it("puts a Module with no band first, then the lowest, with what holds each back", () => {
    const steps = nextSteps({
      ...{ modules: ["reading", "listening", "writing"], standing, types },
      ...{ criteria: [6, 6.5, 6, 5], target: 7 },
    });
    expect(steps.map((step) => [step.module, step.gap])).toEqual([
      ["listening", null],
      ["writing", 1],
      ["reading", 0],
    ]);
    expect(steps[1]?.lowestCriterion).toBe(3);
    expect(steps[2]?.weakest?.type).toBe("matching_headings");
  });

  it("keeps only the Modules asked for, and has no gap without a target", () => {
    const steps = nextSteps({
      modules: ["writing"],
      standing,
      types,
      criteria: null,
      target: null,
    });
    expect(steps).toEqual([
      { module: "writing", now: 6, gap: null, weakest: null, lowestCriterion: null },
    ]);
  });
});
