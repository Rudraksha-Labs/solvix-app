import {
  celebration,
  expressLine,
  lockedBandLine,
  moduleLine,
  reasonWords,
  scoreWords,
  sourceWords,
  timeWords,
  weakestType,
} from "./words";

// Ticket 23: the words of a Result (prototype: Result: Express Mock; Result: Reading Module Mock).

describe("the score and the time", () => {
  it("says a score as '3 of 5'", () => {
    expect(scoreWords({ right: 3, total: 5 })).toBe("3 of 5");
  });

  it.each([
    [45, "45 s"],
    [60, "1 min"],
    [3432, "57 min 12 s"],
    [3600, "60 min"],
  ])("says %i seconds as %s", (seconds, words) => {
    expect(timeWords(seconds)).toBe(words);
  });
});

describe("the line under an Express Mock's score (story 120)", () => {
  it.each([
    [5, 5, "Every one right. Clean sweep."],
    [4, 5, "Nearly all of them. Strong work."],
    [3, 5, "More right than wrong. Look again at the ones you missed."],
    [1, 5, "A start. The answers below show what to look at next."],
    [0, 5, "A tough one. The right answers are below; try again when you are ready."],
  ])("%i of %i: %s", (right, total, line) => {
    expect(expressLine({ right, total })).toBe(line);
  });
});

describe("the line under a Module Mock's Band Score", () => {
  it("compares the band with the Student's target, when they set one", () => {
    expect(moduleLine(7, 7, "reading")).toBe(
      "You reached your target of 7.0. That is exam-ready Reading.",
    );
    expect(moduleLine(6.5, 7, "reading")).toBe("Half a band from your target of 7.0. Close.");
    expect(moduleLine(5, 7, "listening")).toBe(
      "This is your starting line. The breakdown shows where the marks are.",
    );
    expect(moduleLine(6, null, "reading")).toBe("The breakdown below shows where the marks are.");
  });

  it("names the Tier a locked Band Score comes with, from the Settings", () => {
    expect(lockedBandLine({ right: 23, total: 40 }, "Plus")).toBe(
      "23 of 40 right. Plus turns that into a Band Score.",
    );
  });
});

describe("how big the celebration is", () => {
  it.each([
    [{ right: 5, total: 5 }, null, null, "big"],
    [{ right: 3, total: 5 }, null, null, "mid"],
    [{ right: 1, total: 5 }, null, null, "small"],
    [{ right: 30, total: 40 }, 7, 7, "big"],
    [{ right: 23, total: 40 }, 6, 7, "mid"],
    [{ right: 10, total: 40 }, 4, null, "small"],
  ] as const)("%o with band %s and target %s is %s", (score, band, target, size) => {
    expect(celebration(score, band, target)).toBe(size);
  });
});

describe("where the answer is found", () => {
  it("is a paragraph in Reading and a time in Listening", () => {
    expect(sourceWords("reading", "C")).toBe("paragraph C");
    expect(sourceWords("listening", "1:42")).toBe("at 1:42");
  });
});

describe("the weakest Question Type", () => {
  it("is the one with the smallest share right, the first of equals", () => {
    expect(
      weakestType([
        { type: "multiple_choice", right: 10, total: 13 },
        { type: "true_false_not_given", right: 6, total: 13 },
        { type: "sentence_completion", right: 6, total: 13 },
      ]),
    ).toBe("True / False / Not Given");
  });
});

// Ticket 21 (story 126): the word limit's reason, in words, on every Tier and kind.
describe("why a gap answer is wrong", () => {
  it.each([
    [1, "Too many words: the answer allows one word."],
    [2, "Too many words: the answer allows two words."],
    [3, "Too many words: the answer allows three words."],
    [5, "Too many words: the answer allows five words."],
  ])("says the limit of %i", (limit, words) => {
    expect(reasonWords({ kind: "word_limit", limit })).toBe(words);
  });
});
