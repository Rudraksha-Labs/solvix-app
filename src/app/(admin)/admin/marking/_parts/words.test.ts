import { HOSTILE_STRINGS } from "@tests/support/hostile-input";

import {
  changedSaid,
  failedLine,
  failedWhy,
  flagWhy,
  keptSaid,
  markingTitle,
  monthFigures,
  readLine,
  refusalWords,
  seesLine,
  tierShowed,
} from "./words";

// Ticket 32 (stories 247 to 252; prototype: Admin, AI Marking): the page's words.

const NOW = new Date("2026-12-10T06:00:00Z");

describe("this month's figures", () => {
  it("are the Markings, failed, flagged and the average time", () => {
    expect(monthFigures({ markings: 184, failed: 1, flagged: 2, averageSeconds: 41 })).toEqual([
      { label: "Markings", value: "184" },
      { label: "Failed", value: "1" },
      { label: "Flagged", value: "2" },
      { label: "Average time", value: "41 s" },
    ]);
    expect(monthFigures({ markings: 0, failed: 0, flagged: 0, averageSeconds: null })[3]).toEqual({
      label: "Average time",
      value: "None yet",
    });
  });
});

describe("a failed Marking's line", () => {
  it("says when, how many tries and why in plain words", () => {
    const row = {
      ...{ markingId: "m", attemptId: "a", studentId: "s", title: "Academic Writing 1" },
      ...{ place: 2, tries: 6, problem: "timeout", failedAt: new Date("2026-12-10T03:00:00Z") },
    };
    expect(failedLine(row, NOW)).toBe(
      "Today, 08:45 · 6 tries · The AI Provider did not answer in time",
    );
    expect(markingTitle(row)).toBe("Academic Writing 1, Task 2");
  });

  it("never repeats an unknown problem's words", () => {
    for (const text of HOSTILE_STRINGS)
      expect(failedWhy(text)).toBe("The AI Provider refused the request");
    expect(failedWhy(null)).toBe("The AI Provider refused the request");
  });
});

describe("why a Marking was flagged", () => {
  it("names the Criteria apart, with every marking's band", () => {
    expect(
      flagWhy({
        disagreed: [{ criterion: "Lexical Resource", bands: [5.5, 6.5, 6] }],
        outOfLine: null,
      }),
    ).toBe("The markings disagreed by more than half a band: Lexical Resource 5.5, 6.5 and 6.0");
  });

  it("names the bands compared when the Writing band is out of line", () => {
    expect(flagWhy({ disagreed: [], outOfLine: { writing: 5, reading: 7, listening: 6.5 } })).toBe(
      "Writing is far from the Student's other bands: Writing 5.0, Reading 7.0, Listening 6.5",
    );
    expect(flagWhy({ disagreed: [], outOfLine: { writing: 5, reading: null, listening: 7 } })).toBe(
      "Writing is far from the Student's other bands: Writing 5.0, Listening 7.0",
    );
  });
});

describe("what the Student sees, and a read Marking's line", () => {
  const open = { read: null, shown: 6, band: 6 };
  const kept = { read: { state: "kept", adminId: "x", at: NOW }, shown: 6, band: 6 } as const;
  const changed = { read: { state: "changed", adminId: "x", at: NOW }, shown: 6, band: 7 } as const;

  it("says the band was shown straight away, kept, or changed and told", () => {
    expect(seesLine(open)).toBe(
      "The Student already sees 6.0 (shown straight away). Keep it, or change it and the Student is told.",
    );
    expect(seesLine(kept)).toMatch(/^The Student sees 6.0, shown straight away/);
    expect(seesLine(changed)).toBe(
      "The Student now sees 7.0. They were told it changed from 6.0, with your reason.",
    );
  });

  it("says who read it and when", () => {
    expect(readLine(kept, "Bikash", NOW)).toBe("Kept at 6.0 · by Bikash, Today, 11:45");
    expect(readLine(changed, "Bikash", NOW)).toBe(
      "Changed from 6.0 to 7.0; the Student was told · by Bikash, Today, 11:45",
    );
  });
});

describe("the toasts and refusals", () => {
  it("say what happened", () => {
    expect(keptSaid("Rohan", 6)).toEqual({
      text: "Kept at 6.0. Rohan's Result stays as it is.",
      failed: false,
    });
    expect(changedSaid("Rohan", 7)).toEqual({
      text: "Changed to 7.0. Rohan was told.",
      failed: false,
    });
    expect(refusalWords("same-band")).toMatchObject({ failed: true });
    expect(refusalWords("<b>?</b>").text).toBe(
      "That Marking is no longer there. Refresh the page.",
    );
  });

  it("say what the Student's Tier showed them", () => {
    expect(tierShowed("bands")).toMatch(/not what went wrong/);
    expect(tierShowed("detailed")).toMatch(/what went wrong under each Criterion/);
  });
});
