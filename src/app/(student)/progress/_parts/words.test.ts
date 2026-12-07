import { NO_FILTER } from "@/lib/forms/progress";
import type { GoalShown, NextStep } from "@/modules/progress";

import { noBandsWords, noCriteriaWords, noScoresWords, noTypesWords } from "./none-words";
import {
  bandsSummary,
  scoresSummary,
  standingSummary,
  stateWords,
  weeksSummary,
  weekTip,
} from "./summaries";
import {
  daysWords,
  filterWords,
  goalHeading,
  goalLine,
  nextWords,
  overallNote,
  timeInTests,
} from "./words";

// Ticket 36 (stories 141 to 149): the Progress page's words, table-driven. Every band is an
// estimate; sentence case; glossary words keep their capitals.

const day = (iso: string) => new Date(`${iso}T06:00:00Z`);
const goal = (more: Partial<GoalShown> = {}): GoalShown => ({
  ...{ targetBand: 7, examDate: "2027-01-24", daysLeft: 53 },
  ...more,
});

describe("the Goal", () => {
  it.each([
    [goal(), "Band 7.0 by 24 Jan 2027"],
    [goal({ examDate: null }), "Band 7.0"],
    [goal({ targetBand: null }), "Your exam on 24 Jan 2027"],
    [goal({ targetBand: null, examDate: null }), "Set your goal"],
  ])("heads %j as %s", (shown, heading) => {
    expect(goalHeading(shown)).toBe(heading);
  });

  it.each([
    [53, "53 days to your exam"],
    [1, "1 day to your exam"],
    [0, "Your exam is today"],
    [-2, "Your exam date has passed"],
  ])("counts %d days as %s", (days, words) => {
    expect(daysWords(days)).toBe(words);
  });

  const overall = (band: number) => ({ band, modules: ["reading"] as const });
  it.each([
    [
      { goal: goal(), overall: overall(6.5) },
      "Half a band from here to there, and 53 days to do it.",
    ],
    [{ goal: goal(), overall: overall(6) }, "One band from here to there, and 53 days to do it."],
    [{ goal: goal({ daysLeft: null }), overall: overall(5.5) }, "1.5 bands from here to there."],
    [
      { goal: goal(), overall: overall(7.5) },
      "You are at your target of 7.0. Hold it until the exam.",
    ],
    [{ goal: goal(), overall: null }, "Your first Module Mock shows where you stand."],
    [
      { goal: goal({ targetBand: null }), overall: overall(6) },
      "Choose the band you need to see how far there is to go.",
    ],
  ])("says here to there for %j", (input, line) => {
    expect(goalLine({ ...input, bands: true, bandComesWith: "Plus" })).toBe(line);
  });

  it("names the Tier that brings the overall estimate, from Settings", () => {
    const input = { goal: goal(), overall: null, bands: false };
    expect(goalLine({ ...input, bandComesWith: "Silver" })).toMatch(/comes with Silver\./);
    expect(goalLine({ ...input, bandComesWith: null })).not.toMatch(/comes with/);
  });

  it.each([
    [["reading"], "Estimated from your latest Reading Module Mock. Speaking is not counted yet."],
    [
      ["reading", "listening", "writing"],
      "Estimated from your latest Reading, Listening and Writing Module Mocks. Speaking is not counted yet.",
    ],
  ] as const)("says the overall estimate is from %j", (modules, note) => {
    expect(overallNote({ band: 6.5, modules })).toBe(note);
  });
});

describe("the filters in words", () => {
  it.each([
    [NO_FILTER, "Showing everything."],
    [{ ...NO_FILTER, module: "writing" as const }, "Showing: Writing."],
    [
      { module: "reading" as const, kind: "express" as const, period: "30" as const },
      "Showing: Reading, Express Mocks, last 30 days.",
    ],
  ])("%j", (filter, words) => {
    expect(filterWords(filter)).toBe(words);
  });

  it.each([
    [noBandsWords({ ...NO_FILTER, kind: "express" }), /score, not a Band Score/],
    [noBandsWords(NO_FILTER), /No Module Mocks match/],
    [noTypesWords({ ...NO_FILTER, module: "writing" }), /Writing has no Question Types/],
    [noTypesWords(NO_FILTER), /No Reading or Listening answers/],
    [noCriteriaWords({ ...NO_FILTER, module: "reading" }), /belong to Writing/],
    [noCriteriaWords(NO_FILTER), /once a Writing Module Mock is marked/],
    [noScoresWords("listening"), /No Express Mocks in Listening yet/],
    [noScoresWords(null), /in this period/],
  ])("an empty chart says %s", (words, expected) => {
    expect(words).toMatch(expected);
  });
});

describe("the sentences under the charts", () => {
  const point = (module: "reading" | "writing", iso: string, band: number) => ({
    ...{ attemptId: iso, title: "Market towns", module, at: day(iso), band },
  });

  it.each([
    [
      [point("reading", "2026-11-01", 6), point("reading", "2026-11-20", 7)],
      "Reading rose from 6.0 to 7.0 over 2 Module Mocks (1 Nov to 20 Nov).",
    ],
    [
      [point("reading", "2026-11-01", 7), point("reading", "2026-11-20", 6.5)],
      "Reading fell from 7.0 to 6.5 over 2 Module Mocks (1 Nov to 20 Nov).",
    ],
    [
      [point("writing", "2026-11-01", 6), point("writing", "2026-11-20", 6)],
      "Writing stayed at 6.0 over 2 Module Mocks (1 Nov to 20 Nov).",
    ],
    [[point("writing", "2026-11-01", 6)], "Writing: one Module Mock, band 6.0."],
  ])("bands over time: %#", (points, summary) => {
    expect(bandsSummary(points)).toBe(summary);
  });

  const row = { module: "reading" as const, start: 6, now: 6.5, mocks: 2 };
  it.each([
    [
      7,
      "0.5 to go",
      "Reading is at 6.5, up from 6.0, 0.5 below the target. Speaking is coming soon.",
    ],
    [
      6.5,
      "Target reached",
      "Reading is at 6.5, up from 6.0, at the target. Speaking is coming soon.",
    ],
    [null, "", "Reading is at 6.5, up from 6.0. Speaking is coming soon."],
  ])("where I stand with a target of %s", (target, state, summary) => {
    expect(stateWords(row, target)).toBe(state);
    expect(standingSummary([row], target)).toBe(summary);
  });

  const weeks = [
    { start: "2026-11-23", express: 2, module: 1 },
    { start: "2026-11-30", express: 0, module: 0 },
  ];
  it.each([
    [
      null,
      "3 tests over 2 weeks, busiest in the week of 23 Nov.",
      "Week of 23 Nov: 2 Express Mocks, 1 Module Mock",
    ],
    [
      "module" as const,
      "1 test over 2 weeks, busiest in the week of 23 Nov.",
      "Week of 23 Nov: 1 Module Mock",
    ],
  ])("tests each week, kind %s", (kind, summary, tip) => {
    expect(weeksSummary(weeks, kind)).toBe(summary);
    expect(weekTip(weeks[0] ?? { start: "", express: 0, module: 0 }, kind)).toBe(tip);
  });

  it("says no tests over the weeks of an empty period", () => {
    expect(weeksSummary([{ start: "2026-11-30", express: 0, module: 0 }], null)).toBe(
      "0 tests over 1 week.",
    );
  });

  it.each([
    [[], "No scored Express Mocks here."],
    [
      [
        {
          attemptId: "1",
          title: "A",
          module: "reading" as const,
          at: day("2026-11-24"),
          figure: { right: 3, total: 5 },
        },
        {
          attemptId: "2",
          title: "B",
          module: "writing" as const,
          at: day("2026-11-25"),
          figure: null,
        },
        {
          attemptId: "3",
          title: "C",
          module: "reading" as const,
          at: day("2026-12-01"),
          figure: { right: 5, total: 5 },
        },
      ],
      "2 scored Express Mocks: from 3 of 5 on 24 Nov to 5 of 5 on 1 Dec.",
    ],
  ])("Express Mock scores: %#", (points, summary) => {
    expect(scoresSummary(points)).toBe(summary);
  });
});

describe("what to do next, in words", () => {
  const step = (more: Partial<NextStep>): NextStep => ({
    ...{ module: "reading", now: 6.5, gap: 0.5, weakest: null, lowestCriterion: null },
    ...more,
  });
  const weakest = {
    module: "reading" as const,
    type: "matching_headings" as const,
    right: 2,
    total: 6,
  };

  it.each([
    [step({}), true, "Half a band to go in Reading."],
    [
      step({ weakest }),
      true,
      "Half a band to go in Reading. Matching Headings costs you the most marks.",
    ],
    [
      step({ module: "writing", gap: 1, now: 6, lowestCriterion: 1 }),
      true,
      "One band to go in Writing. Coherence and Cohesion is your lowest Criterion.",
    ],
    [step({ gap: -0.5, now: 7.5 }), true, "You have reached 7.5 in Reading."],
    [step({ gap: null }), true, "Reading is at 6.5."],
    [step({ now: null, gap: null }), true, "Take a Reading Module Mock to see where you stand."],
    [step({}), false, "Practise Reading"],
  ])("%j with bands %s", (shown, bands, words) => {
    expect(nextWords(shown, bands)).toBe(words);
  });
});

describe("the time spent in tests (Totals)", () => {
  it.each([
    [0, { value: "0", label: "minutes in tests" }],
    [1, { value: "1", label: "minute in tests" }],
    [20, { value: "20", label: "minutes in tests" }],
    [59, { value: "59", label: "minutes in tests" }],
    [60, { value: "1", label: "hour in tests" }],
    [89, { value: "1", label: "hour in tests" }],
    [150, { value: "3", label: "hours in tests" }],
  ])("%i minutes read as %o, never 0 hours for time spent", (minutes, shown) => {
    expect(timeInTests(minutes)).toEqual(shown);
  });
});
