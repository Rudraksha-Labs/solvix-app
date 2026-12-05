import type { ResultHistory } from "@/modules/results";

import { comparisonWords, RETAKE } from "./retake-words";

// Ticket 35 (story 140; decision 123; prototype: a Result of a retake): the comparison with the
// time before in words, with the earlier score and date, the new score and how many times; a
// Band Score always named an estimate (DS-7).

const NOW = new Date("2026-12-10T06:00:00Z");
const BEFORE = new Date("2026-12-03T05:20:00Z");

const history = (comparison: ResultHistory["comparison"], times = 2): ResultHistory => ({
  ...{ testId: "t", times, number: times },
  comparison,
});

describe("comparisonWords", () => {
  it.each([
    {
      trend: "better" as const,
      lead: "You improved",
      text: "3 of 5 last time (3 Dec), 5 of 5 now. You have taken this Test 2 times.",
    },
    {
      trend: "same" as const,
      lead: "The same as last time",
      text: "3 of 5 last time (3 Dec), 5 of 5 now. You have taken this Test 2 times.",
    },
    {
      trend: "lower" as const,
      lead: "Lower than last time",
      text: "3 of 5 last time (3 Dec), 5 of 5 now. You have taken this Test 2 times.",
    },
  ])("says $lead", ({ trend, lead, text }) => {
    const words = comparisonWords(
      history({
        ...{ state: "compared", trend, beforeAt: BEFORE },
        before: { kind: "score", right: 3, total: 5 },
        now: { kind: "score", right: 5, total: 5 },
      }),
      NOW,
    );
    expect(words).toEqual({ trend, lead, text });
  });

  it("names Band Scores as estimates", () => {
    const words = comparisonWords(
      history(
        {
          ...{ state: "compared", trend: "better", beforeAt: BEFORE },
          before: { kind: "band", band: 6 },
          now: { kind: "band", band: 6.5 },
        },
        3,
      ),
      NOW,
    );
    expect(words?.text).toBe(
      "est. band 6.0 last time (3 Dec), est. band 6.5 now. You have taken this Test 3 times.",
    );
  });

  it("says only how many times when there is no score (a Writing Express Mock)", () => {
    expect(comparisonWords(history({ state: "times-only" }), NOW)).toEqual({
      ...{ trend: null, lead: null },
      text: "You have taken this Test 2 times.",
    });
  });

  it("waits for the Marking before comparing", () => {
    expect(comparisonWords(history({ state: "pending" }), NOW)).toEqual({
      ...{ trend: null, lead: null },
      text: `${RETAKE.pending} You have taken this Test 2 times.`,
    });
  });

  it("says nothing on a first attempt", () => {
    expect(comparisonWords(history(null, 1), NOW)).toBeNull();
    expect(comparisonWords({ testId: "t", times: 3, number: 1, comparison: null }, NOW)).toBeNull();
  });
});
